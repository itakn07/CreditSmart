// js/scoring.js
const SYLVIE_API_BASE =
  typeof window !== 'undefined' && window.location && window.location.origin.includes(':3000')
    ? window.location.origin
    : 'http://localhost:3000';

function formatFCFA(value) {
  return Math.round(Number(value) || 0).toLocaleString('fr-FR') + ' FCFA';
}

function calcMensualite(capital, tauxAnnuel, dureeMois) {
  const months = Math.max(1, parseInt(dureeMois, 10) || 1);
  const cap = Math.max(0, parseFloat(capital) || 0);
  const tm = (parseFloat(tauxAnnuel) || 0) / 100 / 12;

  if (tm === 0) return cap / months;
  return (cap * tm) / (1 - Math.pow(1 + tm, -months));
}

function getAgeProfile(age) {
  const n = parseInt(age, 10) || 30;
  if (n <= 29) return 'jeune';
  if (n <= 54) return 'adulte';
  return 'senior';
}

// Calcul local conservé en secours si l'API est inaccessible
function evaluateSylvieLocal(dossier) {
  const salaire = parseFloat(dossier.salaire) || 0;
  const autresRev = parseFloat(dossier.autresRev) || 0;
  const charges = parseFloat(dossier.charges) || 0;
  const encours = parseFloat(dossier.encours) || 0;
  const montant = parseFloat(dossier.montant) || 0;
  const taux = parseFloat(dossier.taux) || 10.5;
  const duree = parseInt(dossier.duree, 10) || 12;
  const anciennete = parseInt(dossier.anciennete, 10) || 0;
  const contrat = dossier.contrat || 'cdi';
  const moralite = dossier.moralite || 'sain';

  const rNet = salaire + 0.5 * autresRev;
  const mens = calcMensualite(montant, taux, duree);
  const te = rNet > 0 ? ((encours + mens) / rNet) * 100 : 100;
  const rav = rNet - charges - encours - mens;
  const ravRatio = rNet > 0 ? (rav / rNet) * 100 : -100;

  let ptsTe = te <= 25 ? 35 : te <= 33 ? 25 : te <= 40 ? 12 : 0;
  let ptsRav = ravRatio >= 40 ? 25 : ravRatio >= 25 ? 15 : ravRatio >= 15 ? 7 : 0;
  let ptsStab =
    contrat === 'cdi' && anciennete >= 24
      ? 20
      : anciennete >= 12
        ? 14
        : anciennete >= 6
          ? 8
          : 2;
  let ptsMor =
    moralite === 'sain'
      ? 20
      : moralite === 'leger'
        ? 12
        : moralite === 'alerte'
          ? 4
          : 0;

  const score = ptsTe + ptsRav + ptsStab + ptsMor;
  const critique = rav < 0 || moralite === 'critique';

  let risque = 'Faible';
  let couleur = 'Vert';
  let decision = 'Accordé';

  if (critique || score < 50) {
    risque = 'Fort';
    couleur = 'Rouge';
    decision = 'Refusé';
  } else if (score < 75) {
    risque = 'Moyen';
    couleur = 'Orange';
    decision = 'En cours';
  }

  return {
    mens,
    te,
    rav,
    score,
    risque,
    couleur,
    decision,
    source: 'local'
  };
}

// Appel réel vers le backend Node/Express + Python (sylvie_ia.py) + MySQL
async function evaluateSylvie(dossier) {
  const salaire = parseFloat(dossier.salaire ?? dossier.revenu_mensuel_xaf) || 0;
  const autresRev = parseFloat(dossier.autresRev) || 0;
  const charges = parseFloat(dossier.charges ?? dossier.charges_mensuelles_xaf) || 0;
  const encours = parseFloat(dossier.encours) || 0;
  const revenuTotal = salaire + 0.5 * autresRev;
  const chargesTotales = charges + encours;
  const montant = parseFloat(dossier.montant ?? dossier.montant_demande_xaf) || 0;
  const duree = parseInt(dossier.duree ?? dossier.duree_mois, 10) || 12;
  const dossierId = dossier.id ?? dossier.dossier_id ?? null;

  try {
    const res = await fetch(`${SYLVIE_API_BASE}/api/sylvie/analyser`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dossier_id: dossierId,
        revenu: revenuTotal,
        charges: chargesTotales,
        montant,
        duree
      })
    });

    const data = await res.json();
    if (!res.ok || !data.success || !data.analyse) {
      throw new Error(data.message || 'Erreur réponse Sylvie API');
    }

    const a = data.analyse;
    const score = Number(a.score_ia ?? 0);
    const risque = a.risque || (score >= 75 ? 'Faible' : score >= 50 ? 'Moyen' : 'Fort');
    const couleur =
      risque === 'Faible' ? 'Vert' : risque === 'Moyen' ? 'Orange' : 'Rouge';
    const decision =
      a.recommandation || (risque === 'Faible' ? 'Accordé' : risque === 'Moyen' ? 'En cours' : 'Refusé');

    return {
      mens: Number(a.mensualite ?? calcMensualite(montant, dossier.taux || 10.5, duree)),
      te: Number(a.te_pct ?? 0),
      rav: Number(a.capacite_remboursement_xaf ?? 0),
      score,
      risque,
      couleur,
      decision,
      synthese: a.synthese_sylvie || '',
      analyseId: a.id || null,
      source: 'backend'
    };
  } catch (err) {
    console.warn('Bascule sur evaluateSylvieLocal :', err.message);
    return evaluateSylvieLocal(dossier);
  }
}