// js/store.js
const DOSSIERS_STORAGE_KEY = 'creditsmart_dossiers_v1';
const NOTIFS_STORAGE_KEY = 'creditsmart_notifs_v1';
const STORE_API_BASE =
  typeof window !== 'undefined' && window.location && window.location.origin.includes(':3000')
    ? window.location.origin
    : 'http://localhost:3000';

const DEFAULT_DOSSIERS = [
  {
    id: 1,
    ref: 'CS-2026-021',
    client: 'Clarisse Moukengue',
    sexe: 'F',
    age: 26,
    profil: 'jeune',
    contrat: 'cdi',
    anciennete: 30,
    moralite: 'sain',
    salaire: 420000,
    autresRev: 0,
    charges: 90000,
    encours: 15000,
    produit: 'Crédit à la consommation',
    taux: 10.5,
    montant: 1200000,
    duree: 24,
    score: 86,
    couleur: 'Vert',
    risque: 'Faible',
    decision: 'Accordé',
    scope: ['semaine', 'mois', 'annee'],
    createdAt: '2026-12-10T09:30:00.000Z',
    analysedPlus: false,
    sylviePlusNote: ''
  },
  {
    id: 2,
    ref: 'CS-2026-020',
    client: 'Patrick Nzala',
    sexe: 'M',
    age: 38,
    profil: 'adulte',
    contrat: 'cdi',
    anciennete: 18,
    moralite: 'leger',
    salaire: 500000,
    autresRev: 50000,
    charges: 130000,
    encours: 60000,
    produit: "Crédit d'équipement",
    taux: 9.0,
    montant: 2000000,
    duree: 24,
    score: 65,
    couleur: 'Orange',
    risque: 'Moyen',
    decision: 'En cours',
    scope: ['semaine', 'mois', 'annee'],
    createdAt: '2026-12-09T14:15:00.000Z',
    analysedPlus: true,
    sylviePlusNote:
      'Après simulation +15 % de charges, le reste à vivre reste positif. Accord envisageable avec prélèvement domicilié.'
  },
  {
    id: 3,
    ref: 'CS-2026-019',
    client: 'Nadège Koumba',
    sexe: 'F',
    age: 31,
    profil: 'adulte',
    contrat: 'cdd',
    anciennete: 8,
    moralite: 'alerte',
    salaire: 280000,
    autresRev: 0,
    charges: 110000,
    encours: 45000,
    produit: "Crédit d'équipement",
    taux: 9.0,
    montant: 1800000,
    duree: 24,
    score: 43,
    couleur: 'Rouge',
    risque: 'Fort',
    decision: 'En cours',
    scope: ['semaine', 'mois', 'annee'],
    createdAt: '2026-12-08T11:00:00.000Z',
    analysedPlus: false,
    sylviePlusNote: ''
  },
  {
    id: 4,
    ref: 'CS-2026-018',
    client: 'Jean-Marc Mbemba',
    sexe: 'M',
    age: 58,
    profil: 'senior',
    contrat: 'cdi',
    anciennete: 48,
    moralite: 'sain',
    salaire: 460000,
    autresRev: 40000,
    charges: 120000,
    encours: 50000,
    produit: 'Crédit à la consommation',
    taux: 10.5,
    montant: 1500000,
    duree: 18,
    score: 61,
    couleur: 'Orange',
    risque: 'Moyen',
    decision: 'En cours',
    scope: ['semaine', 'mois', 'annee'],
    createdAt: '2026-12-07T16:45:00.000Z',
    analysedPlus: false,
    sylviePlusNote: ''
  }
];

const DEFAULT_NOTIFS = [
  {
    id: 1,
    titre: 'Nouveau dossier · CS-2026-019',
    texte: "Transmis par l'agent clientèle (Risque Fort / Rouge)."
  },
  {
    id: 2,
    titre: 'Nouveau dossier · CS-2026-018',
    texte: "Transmis par l'agent clientèle (Risque Moyen / Orange)."
  }
];

function mapDbDossierToUi(row, extra = {}) {
  const score = row.score_ia != null ? Number(row.score_ia) : (extra.score ?? null);
  const risque = row.risque_ia || extra.risque || null;
  const couleur =
    extra.couleur ||
    (risque === 'Faible' ? 'Vert' : risque === 'Moyen' ? 'Orange' : risque === 'Fort' ? 'Rouge' : null);

  return {
    id: row.id,
    ref: row.reference_dossier || extra.ref || `CS-${row.id}`,
    client: row.client_nom || extra.client || '',
    telephone: row.client_telephone || extra.telephone || '',
    typeEmprunteur: row.type_emprunteur || extra.typeEmprunteur || 'Salarie',
    sexe: extra.sexe || 'F',
    age: extra.age || 30,
    profil: extra.profil || (typeof getAgeProfile === 'function' ? getAgeProfile(extra.age || 30) : 'adulte'),
    contrat: extra.contrat || 'cdi',
    anciennete: extra.anciennete ?? 0,
    moralite: extra.moralite || 'sain',
    salaire: Number(row.revenu_mensuel_xaf ?? extra.salaire ?? 0),
    autresRev: Number(extra.autresRev ?? 0),
    charges: Number(row.charges_mensuelles_xaf ?? extra.charges ?? 0),
    encours: Number(extra.encours ?? 0),
    produit: row.objet_credit || extra.produit || 'Crédit à la consommation',
    garantie: row.garantie_proposee || extra.garantie || '',
    taux: Number(row.taux_interet_annuel ?? extra.taux ?? 10.5),
    montant: Number(row.montant_demande_xaf ?? extra.montant ?? 0),
    duree: Number(row.duree_mois ?? extra.duree ?? 12),
    statutDossier: row.statut_dossier || 'En cours',
    score,
    couleur,
    risque,
    decision: row.statut_dossier || extra.decision || 'En cours',
    scope: ['semaine', 'mois', 'annee'],
    createdAt: row.created_at || extra.createdAt || new Date().toISOString(),
    analysedPlus: Boolean(extra.analysedPlus),
    sylviePlusNote: extra.sylviePlusNote || ''
  };
}

function getDossiers() {
  try {
    const raw = localStorage.getItem(DOSSIERS_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(DOSSIERS_STORAGE_KEY, JSON.stringify(DEFAULT_DOSSIERS));
      return [...DEFAULT_DOSSIERS];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [...DEFAULT_DOSSIERS];
  } catch (err) {
    console.warn('Erreur lecture dossiers CreditSmart :', err);
    return [...DEFAULT_DOSSIERS];
  }
}

function saveDossiers(list) {
  localStorage.setItem(DOSSIERS_STORAGE_KEY, JSON.stringify(list));
}

async function syncDossiersFromApi(filtres = {}) {
  const params = new URLSearchParams();
  if (filtres.statut) params.set('statut', filtres.statut);
  const query = params.toString() ? `?${params.toString()}` : '';

  const res = await fetch(`${STORE_API_BASE}/api/dossiers${query}`);
  const data = await res.json();

  if (!res.ok || !data.success) {
    throw new Error(data.message || 'Erreur lors du chargement des dossiers.');
  }

  const existing = getDossiers();
  const mapped = (data.dossiers || []).map((row) => {
    const prev = existing.find((item) => Number(item.id) === Number(row.id)) || {};
    return mapDbDossierToUi(row, prev);
  });

  saveDossiers(mapped);
  return mapped;
}

function generateNextRef(dossiers) {
  const year = new Date().getFullYear();
  const maxNum = dossiers.reduce((max, item) => {
    const match = String(item.ref || '').match(/(\d+)$/);
    const num = match ? parseInt(match[1], 10) : 0;
    return Math.max(max, num);
  }, 21);

  const nextNum = String(maxNum + 1).padStart(3, '0');
  return `CS-${year}-${nextNum}`;
}

function resolveCurrentAgentId(input) {
  if (input && input.agent_id) return input.agent_id;

  const keys = ['creditsmart_user', 'currentUser', 'user', 'auth_user'];
  for (const key of keys) {
    try {
      const rawSession = sessionStorage.getItem(key);
      if (rawSession) {
        const parsed = JSON.parse(rawSession);
        const id = parsed?.id ?? parsed?.user?.id ?? parsed?.agent_id;
        if (id) return id;
      }
      const rawLocal = localStorage.getItem(key);
      if (rawLocal) {
        const parsed = JSON.parse(rawLocal);
        const id = parsed?.id ?? parsed?.user?.id ?? parsed?.agent_id;
        if (id) return id;
      }
    } catch (_) {
      // Ignore les entrées non-JSON
    }
  }
  return null;
}

async function createDossier(input) {
  const dossiers = getDossiers();
  const age = parseInt(input.age, 10) || 30;
  const profil = input.profil || (typeof getAgeProfile === 'function' ? getAgeProfile(age) : 'adulte');
  const salaire = Math.max(0, parseFloat(input.salaire) || 0);
  const autresRev = Math.max(0, parseFloat(input.autresRev) || 0);
  const charges = Math.max(0, parseFloat(input.charges) || 0);
  const encours = Math.max(0, parseFloat(input.encours) || 0);
  const montant = Math.max(0, parseFloat(input.montant) || 0);
  const duree = Math.max(1, parseInt(input.duree, 10) || 12);
  const taux = parseFloat(input.taux) || 10.5;

  const agentId = resolveCurrentAgentId(input);

  const payloadApi = {
    client_nom: (input.client || input.client_nom || '').trim(),
    client_telephone: input.telephone || input.client_telephone || null,
    type_emprunteur: input.typeEmprunteur || input.type_emprunteur || 'Salarie',
    revenu_mensuel_xaf: salaire + 0.5 * autresRev,
    charges_mensuelles_xaf: charges + encours,
    montant_demande_xaf: montant,
    duree_mois: duree,
    taux_interet_annuel: taux,
    objet_credit: input.produit || input.objet_credit || 'Crédit à la consommation',
    garantie_proposee: input.garantie || input.garantie_proposee || 'Domiciliation salaire',
    statut_dossier: 'NOUVEAU',
    agent_id: agentId
  };

  let createdRow = null;
  try {
    const res = await fetch(`${STORE_API_BASE}/api/dossiers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payloadApi)
    });
    const data = await res.json();
    if (!res.ok || !data.success || !data.dossier) {
      throw new Error(data.message || 'Échec de création du dossier dans MySQL.');
    }
    createdRow = data.dossier;
  } catch (apiErr) {
    console.error('Erreur POST /api/dossiers :', apiErr);
    throw apiErr;
  }

  const dossierPourSylvie = mapDbDossierToUi(createdRow, {
    ...input,
    age,
    profil,
    salaire,
    autresRev,
    charges,
    encours,
    montant,
    duree,
    taux
  });

  const evalRes =
    typeof evaluateSylvie === 'function'
      ? await evaluateSylvie(dossierPourSylvie)
      : { score: 60, couleur: 'Orange', risque: 'Moyen', decision: 'En cours' };

  const newDossier = {
    ...dossierPourSylvie,
    score: evalRes.score,
    couleur: evalRes.couleur,
    risque: evalRes.risque,
    decision: evalRes.decision
  };

  const updated = [newDossier, ...dossiers.filter((d) => Number(d.id) !== Number(newDossier.id))];
  saveDossiers(updated);

  if (newDossier.couleur === 'Orange' || newDossier.couleur === 'Rouge') {
    addNotification({
      titre: `Nouveau dossier · ${newDossier.ref}`,
      texte: `${newDossier.client} (Risque ${newDossier.risque} / ${newDossier.couleur}) transmis à l'analyse.`
    });
  }

  return { dossier: newDossier, evalRes, dossiers: updated };
}

function getNotifications() {
  try {
    const raw = localStorage.getItem(NOTIFS_STORAGE_KEY);
    if (!raw) {
      localStorage.setItem(NOTIFS_STORAGE_KEY, JSON.stringify(DEFAULT_NOTIFS));
      return [...DEFAULT_NOTIFS];
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [...DEFAULT_NOTIFS];
  } catch (err) {
    return [...DEFAULT_NOTIFS];
  }
}

function saveNotifications(list) {
  localStorage.setItem(NOTIFS_STORAGE_KEY, JSON.stringify(list));
}

function addNotification(notif) {
  const list = getNotifications();
  list.unshift({
    id: Date.now(),
    titre: notif.titre,
    texte: notif.texte
  });
  saveNotifications(list);
  return list;
}