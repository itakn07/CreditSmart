const express = require('express');
const cors = require('cors');
require('dotenv').config();
const pool = require('./db');
const path = require('path');
const { execFile } = require('child_process');

const app = express();
app.use(express.static(path.join(__dirname, '../frontend')));
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Route de test pour vérifier que le serveur et MySQL fonctionnent
app.get('/api/health', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT 1 AS ok');
    res.json({
      status: 'ok',
      database: rows[0].ok === 1 ? 'connected' : 'error'
    });
  } catch (error) {
    console.error('Erreur de connexion MySQL :', error.message);
    res.status(500).json({
      status: 'error',
      message: 'Impossible de se connecter à MySQL'
    });
  }
});

// Route de connexion (Login)
app.post('/api/auth/login', async (req, res) => {
  const { email, mdp } = req.body || {};

  if (!email || !mdp) {
    return res.status(400).json({
      success: false,
      message: 'Veuillez renseigner votre e-mail et votre mot de passe.'
    });
  }

  try {
    const [rows] = await pool.query(
      `SELECT id, nom_complet, email, mdp, role, agence, statut
       FROM utilisateurs
       WHERE email = ? LIMIT 1`,
      [email.trim().toLowerCase()]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: 'Identifiants incorrects.'
      });
    }

    const utilisateur = rows[0];

    if (utilisateur.statut !== 'ACTIF') {
      return res.status(403).json({
        success: false,
        message: 'Compte inactif ou suspendu.'
      });
    }

    if (utilisateur.mdp !== mdp) {
      return res.status(401).json({
        success: false,
        message: 'Identifiants incorrects.'
      });
    }

    return res.json({
      success: true,
      message: 'Connexion réussie.',
      utilisateur: {
        id: utilisateur.id,
        nom_complet: utilisateur.nom_complet,
        email: utilisateur.email,
        role: utilisateur.role,
        agence: utilisateur.agence,
        statut: utilisateur.statut
      }
    });
  } catch (error) {
    console.error('Erreur /api/auth/login :', error.message);
    return res.status(500).json({
      success: false,
      message: 'Erreur interne du serveur.'
    });
  }
});

// Lister tous les comptes (sans renvoyer mdp)
app.get('/api/users', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, nom_complet, email, role, agence, statut, created_at, updated_at
       FROM utilisateurs
       ORDER BY id DESC`
    );
    res.json({ success: true, users: rows });
  } catch (error) {
    console.error('Erreur GET /api/users :', error.message);
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
});

// Voir les informations détaillées d'un compte
app.get('/api/users/:id', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, nom_complet, email, role, agence, statut, created_at, updated_at
       FROM utilisateurs
       WHERE id = ? LIMIT 1`,
      [req.params.id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Compte introuvable.' });
    }
    res.json({ success: true, user: rows[0] });
  } catch (error) {
    console.error('Erreur GET /api/users/:id :', error.message);
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
});

// Créer un compte (rôle + mot de passe attribués par l'admin)
app.post('/api/users', async (req, res) => {
  const { nom_complet, email, mdp, role, agence, statut } = req.body || {};

  if (!nom_complet || !email || !mdp || !role) {
    return res.status(400).json({
      success: false,
      message: 'nom_complet, email, mdp et role sont obligatoires.'
    });
  }

  try {
    const cleanEmail = String(email).trim().toLowerCase();
    const [result] = await pool.query(
      `INSERT INTO utilisateurs (nom_complet, email, mdp, role, agence, statut)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        String(nom_complet).trim(),
        cleanEmail,
        String(mdp),
        String(role).trim(),
        agence ? String(agence).trim() : null,
        statut ? String(statut).trim() : 'ACTIF'
      ]
    );

    res.status(201).json({
      success: true,
      message: 'Compte créé avec succès.',
      user: {
        id: result.insertId,
        nom_complet: String(nom_complet).trim(),
        email: cleanEmail,
        role: String(role).trim(),
        agence: agence ? String(agence).trim() : null,
        statut: statut ? String(statut).trim() : 'ACTIF'
      }
    });
  } catch (error) {
    console.error('Erreur POST /api/users :', error.message);
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Cet e-mail existe déjà.' });
    }
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
});

// Modifier le rôle ou le statut d'un compte
app.patch('/api/users/:id', async (req, res) => {
  const { role, statut, agence } = req.body || {};

  try {
    const [existing] = await pool.query('SELECT id FROM utilisateurs WHERE id = ? LIMIT 1', [req.params.id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Compte introuvable.' });
    }

    const champs = [];
    const valeurs = [];

    if (role !== undefined) {
      champs.push('role = ?');
      valeurs.push(String(role).trim());
    }
    if (statut !== undefined) {
      champs.push('statut = ?');
      valeurs.push(String(statut).trim());
    }
    if (agence !== undefined) {
      champs.push('agence = ?');
      valeurs.push(agence ? String(agence).trim() : null);
    }

    if (champs.length === 0) {
      return res.status(400).json({ success: false, message: 'Aucune donnée à modifier.' });
    }

    valeurs.push(req.params.id);
    await pool.query(`UPDATE utilisateurs SET ${champs.join(', ')} WHERE id = ?`, valeurs);

    res.json({ success: true, message: 'Compte mis à jour.' });
  } catch (error) {
    console.error('Erreur PATCH /api/users/:id :', error.message);
    res.status(500).json({ success: false, message: 'Erreur serveur.' });
  }
});

// Appeler le script d'analyse de sylvie_ia.py
function execPythonSylvie(payloadObj) {
  return new Promise((resolve, reject) => {
    const scriptPath = path.join(__dirname, 'sylvie_ia.py');
    const jsonArg = JSON.stringify(payloadObj);

    execFile('python', [scriptPath, jsonArg], (error, stdout, stderr) => {
      if (error) {
        return reject(new Error(stderr || error.message));
      }
      try {
        const parsed = JSON.parse(stdout.trim());
        resolve(parsed);
      } catch (e) {
        reject(new Error(`Réponse Python invalide : ${stdout}`));
      }
    });
  });
}

const RECOMMANDATIONS_SYLVIE_AUTORISEES = ['FAVORABLE', 'VIGILANCE', 'DEFAVORABLE'];

function normaliserRecommandationSylvie(raw, risque) {
  const txt = String(raw || '').trim().toUpperCase();
  if (RECOMMANDATIONS_SYLVIE_AUTORISEES.includes(txt)) return txt;
  if (txt.includes('REFUS') || txt.includes('DEFAVORABLE') || risque === 'Fort') {
    return 'DEFAVORABLE';
  }
  if (
    txt.includes('CONDITION') ||
    txt.includes('COURS') ||
    txt.includes('VIGILANCE') ||
    risque === 'Moyen'
  ) {
    return 'VIGILANCE';
  }
  return 'FAVORABLE';
}

// Route unique d'analyse IA par Sylvie (modèle scikit-learn + enregistrement MySQL)
app.post('/api/sylvie/analyser', async (req, res) => {
  try {
    const dossier = req.body || {};

    const revenu = Number(dossier.revenu ?? dossier.revenu_mensuel ?? 0);
    const charges = Number(dossier.charges ?? dossier.charges_mensuelles ?? 0);
    const montant = Number(dossier.montant ?? dossier.montant_demande ?? 0);
    const duree = Number(dossier.duree ?? dossier.duree_mois ?? 24);
    const tauxAnnuel = Number(dossier.taux_annuel ?? dossier.taux ?? 8.5);

    const resultatIA = await execPythonSylvie({
      revenu,
      charges,
      montant,
      duree,
      taux_annuel: tauxAnnuel
    });

    const mensualiteNum = Number(resultatIA.mensualite ?? 0);
    const teNum = Number(resultatIA.te_pct ?? 0);
    const scoreNum = Number(resultatIA.score_ia ?? 0);
    const probaNum = Number(resultatIA.probabilite_risque ?? 0);
    const risque =
      resultatIA.risque || (scoreNum >= 75 ? 'Faible' : scoreNum >= 50 ? 'Moyen' : 'Fort');

    const capaciteRemboursementXaf =
      resultatIA.reste_a_vivre_xaf !== undefined && resultatIA.reste_a_vivre_xaf !== null
        ? Number(resultatIA.reste_a_vivre_xaf)
        : Math.round(revenu - charges - mensualiteNum);

    const recommandationDb = normaliserRecommandationSylvie(resultatIA.recommandation, risque);

    const syntheseSylvie =
      `Risque ${risque} (probabilité IA : ${Math.round(probaNum * 100)}%, ` +
      `score : ${scoreNum}/100, TE : ${teNum}%, ` +
      `capacité restante : ${capaciteRemboursementXaf.toLocaleString('fr-FR')} XAF).`;

    let analyseId = null;
    const dossierId = Number(dossier.dossier_id) || null;

    if (dossierId) {
      let executePar =
        dossier.execute_par !== undefined &&
        dossier.execute_par !== null &&
        String(dossier.execute_par).trim() !== ''
          ? String(dossier.execute_par).trim()
          : null;

      if (!executePar) {
        const [agents] = await pool.query(
          `SELECT id FROM utilisateurs WHERE role = 'agent_client' ORDER BY id ASC LIMIT 1`
        );
        executePar = agents[0]?.id ? String(agents[0].id) : 'systeme';
      }

      const [insertRes] = await pool.query(
        `INSERT INTO analyses_sylvie (
          dossier_id,
          mensualite_estimee_xaf,
          taux_endettement_pct,
          capacite_remboursement_xaf,
          score_sylvie,
          recommandation_sylvie,
          synthese_sylvie,
          execute_par
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          dossierId,
          mensualiteNum,
          teNum,
          capaciteRemboursementXaf,
          scoreNum,
          recommandationDb,
          syntheseSylvie,
          executePar
        ]
      );
      analyseId = insertRes.insertId;

      await pool.query(
        `UPDATE dossiers_credit
         SET statut_dossier = 'PRE_SCORE_SYLVIE'
         WHERE id = ? AND statut_dossier = 'NOUVEAU'`,
        [dossierId]
      );
    }

    res.json({
      success: true,
      analyseId,
      analyse: {
        ...resultatIA,
        id: analyseId,
        mensualite: mensualiteNum,
        te_pct: teNum,
        score_ia: scoreNum,
        risque,
        capacite_remboursement_xaf: capaciteRemboursementXaf,
        reste_a_vivre_xaf: capaciteRemboursementXaf,
        recommandation_db: recommandationDb,
        synthese_sylvie: syntheseSylvie
      }
    });
  } catch (err) {
    console.error('Erreur /api/sylvie/analyser :', err);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de l’analyse IA Sylvie ou de l’enregistrement.',
      debug: err.sqlMessage || err.message,
      code: err.code || null
    });
  }
});

const AVIS_EXPERT_AUTORISES = [
  'VALIDE_SOUS_CONDITIONS',
  'RECOMMANDATION_ACCORD',
  'RECOMMANDATION_REJET',
  'REVISION_REQUISE'
];

function normaliserAvisExpert(raw, scorePlus) {
  const txt = String(raw || '').trim().toUpperCase();
  if (AVIS_EXPERT_AUTORISES.includes(txt)) return txt;
  if (txt.includes('REJET') || txt.includes('REFUS') || txt.includes('DEFAVORABLE')) {
    return 'RECOMMANDATION_REJET';
  }
  if (txt.includes('ACCORD') || txt.includes('FAVORABLE')) {
    return 'RECOMMANDATION_ACCORD';
  }
  if (txt.includes('REVISION') || txt.includes('ESCALAD')) {
    return 'REVISION_REQUISE';
  }
  if (Number.isFinite(Number(scorePlus))) {
    if (Number(scorePlus) >= 75) return 'RECOMMANDATION_ACCORD';
    if (Number(scorePlus) >= 50) return 'VALIDE_SOUS_CONDITIONS';
    return 'RECOMMANDATION_REJET';
  }
  return 'VALIDE_SOUS_CONDITIONS';
}

// Route d'analyse avancée Sylvie + (stress test IA + enregistrement MySQL)
app.post('/api/sylvie-plus/analyser', async (req, res) => {
  try {
    const dossier = req.body || {};

    const resultatPlus = await execPythonSylvie({
      mode: 'plus',
      revenu: dossier.revenu ?? dossier.revenu_mensuel ?? 0,
      charges: dossier.charges ?? dossier.charges_mensuelles ?? 0,
      montant: dossier.montant ?? dossier.montant_demande ?? 0,
      duree: dossier.duree ?? dossier.duree_mois ?? 24,
      taux_annuel: dossier.taux_annuel ?? 8.5,
      choc_revenu_pct: dossier.choc_revenu_pct ?? 15,
      choc_taux_pts: dossier.choc_taux_pts ?? 2
    });

    let analysePlusId = null;
    const dossierId = Number(dossier.dossier_id) || null;

    if (dossierId) {
      let analysteId = Number(dossier.analyste_id) || null;
      if (!analysteId) {
        const [analystes] = await pool.query(
          `SELECT id FROM utilisateurs WHERE role = 'analystes' ORDER BY id ASC LIMIT 1`
        );
        analysteId = analystes[0]?.id || null;
      }

      const avisExpertDb = normaliserAvisExpert(
        resultatPlus.avis_expert,
        resultatPlus.score_sylvie_plus
      );

      const [insertRes] = await pool.query(
        `INSERT INTO analyses_sylvie_plus (
          dossier_id,
          choc_revenu_pct,
          choc_taux_pts,
          taux_endettement_stresse_pct,
          marge_securite_xaf,
          score_sylvie_plus,
          avis_expert,
          conditions_proposees,
          commentaire_analyste,
          analyste_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          dossierId,
          Number(resultatPlus.choc_revenu_pct ?? dossier.choc_revenu_pct ?? 15),
          Number(resultatPlus.choc_taux_pts ?? dossier.choc_taux_pts ?? 2),
          Number(resultatPlus.taux_endettement_stresse_pct ?? 0),
          Number(resultatPlus.marge_securite_xaf ?? 0),
          Number(resultatPlus.score_sylvie_plus ?? 0),
          avisExpertDb,
          resultatPlus.conditions_proposees || null,
          dossier.commentaire_analyste ? String(dossier.commentaire_analyste).trim() : null,
          analysteId
        ]
      );
      analysePlusId = insertRes.insertId;

      await pool.query(
        `UPDATE dossiers_credit
         SET statut_dossier = 'EN_ANALYSE_SYLVIE_PLUS',
             analyste_id = COALESCE(analyste_id, ?)
         WHERE id = ?`,
        [analysteId, dossierId]
      );
    }

    res.json({
      success: true,
      analysePlusId,
      analysePlus: {
        ...resultatPlus,
        id: analysePlusId,
        avis_expert_db: normaliserAvisExpert(
          resultatPlus.avis_expert,
          resultatPlus.score_sylvie_plus
        )
      }
    });
  } catch (err) {
    console.error('Erreur /api/sylvie-plus/analyser :', err);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de l’analyse Sylvie +.',
      debug: err.sqlMessage || err.message,
      code: err.code || null
    });
  }
});

// Route pour enregistrer une décision et mettre à jour le statut du dossier
function normaliserRoleDecideur(raw) {
  const txt = String(raw || '').trim().toLowerCase();
  if (txt.includes('admin')) return 'admin';
  return 'chef_service';
}

function normaliserDecisionDb(raw) {
  const txt = String(raw || '').trim().toUpperCase();
  if (txt.includes('REFUS') || txt.includes('REJET')) return 'REFUSE';
  if (txt.includes('CONDITION')) return 'ACCORDE_SOUS_CONDITIONS';
  if (txt.includes('COMPLEMENT') || txt.includes('REVISION')) return 'COMPLEMENT_REQUIS';
  if (txt.includes('ACCORD') || txt.includes('VALIDE') || txt.includes('APPROUV')) return 'ACCORDE';
  return 'EN_ATTENTE';
}

// Route complète pour enregistrer une décision et mettre à jour le statut du dossier
app.post('/api/decisions', async (req, res) => {
  const {
    dossier_id,
    decideur_id,
    role_decideur,
    decision,
    montant_accorde_xaf,
    motif,
    statut_dossier
  } = req.body || {};

  if (!dossier_id || !decision) {
    return res.status(400).json({
      success: false,
      message: 'dossier_id et decision sont obligatoires.'
    });
  }

  const connection = await pool.getConnection();

  try {
    await connection.beginTransaction();

    const [dossiers] = await connection.query(
      'SELECT id, montant_demande_xaf FROM dossiers_credit WHERE id = ? LIMIT 1',
      [dossier_id]
    );

    if (dossiers.length === 0) {
      await connection.rollback();
      return res.status(404).json({
        success: false,
        message: 'Dossier de crédit introuvable.'
      });
    }

    let decideurId = Number(decideur_id) || null;
    if (!decideurId) {
      const [decideurs] = await connection.query(
        `SELECT id FROM utilisateurs
         WHERE role IN ('analystes', 'chef_service')
         ORDER BY id ASC LIMIT 1`
      );
      decideurId = decideurs[0]?.id || null;
    }

    if (!decideurId) {
      await connection.rollback();
      return res.status(400).json({
        success: false,
        message: 'Aucun décideur valide trouvé pour decideur_id.'
      });
    }

    const decisionPropre = String(decision).trim();
    const decisionDb = normaliserDecisionDb(decisionPropre);
    const roleDecideurDb = normaliserRoleDecideur(role_decideur);
    const motifFinal = motif && String(motif).trim()
      ? String(motif).trim()
      : `Décision ${decisionDb} enregistrée via Sylvie +`;

    const montantFinal =
      montant_accorde_xaf !== undefined && montant_accorde_xaf !== null && montant_accorde_xaf !== ''
        ? Number(montant_accorde_xaf)
        : decisionDb === 'ACCORDE' || decisionDb === 'ACCORDE_SOUS_CONDITIONS'
          ? Number(dossiers[0].montant_demande_xaf)
          : 0;

    const [insertRes] = await connection.query(
      `INSERT INTO decisions_credit (
        dossier_id,
        decideur_id,
        role_decideur,
        decision,
        montant_accorde_xaf,
        motif
      ) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        dossier_id,
        decideurId,
        roleDecideurDb,
        decisionDb,
        montantFinal,
        motifFinal
      ]
    );

    const nouveauStatut = statut_dossier
      ? String(statut_dossier).trim()
      : decisionDb === 'ACCORDE' || decisionDb === 'ACCORDE_SOUS_CONDITIONS'
        ? 'APPROUVE'
        : decisionDb === 'REFUSE'
          ? 'REJETE'
          : 'SOUMIS_VALIDATION';

    await connection.query(
      `UPDATE dossiers_credit
       SET statut_dossier = ?
       WHERE id = ?`,
      [nouveauStatut, dossier_id]
    );

    await connection.commit();

    res.status(201).json({
      success: true,
      message: 'Décision enregistrée et dossier mis à jour.',
      decisionId: insertRes.insertId,
      decideur_id: decideurId,
      role_decideur: roleDecideurDb,
      decision: decisionDb,
      statut_dossier: nouveauStatut
    });
  } catch (err) {
    await connection.rollback();
    console.error('Erreur POST /api/decisions :', err.message);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de l’enregistrement de la décision.',
      debug: err.sqlMessage || err.message,
      code: err.code || null
    });
  } finally {
    connection.release();
  }
});

const STATUTS_DOSSIER_AUTORISES = [
  'NOUVEAU',
  'PRE_SCORE_SYLVIE',
  'EN_ANALYSE_SYLVIE_PLUS',
  'SOUMIS_VALIDATION',
  'APPROUVE',
  'REJETE',
  'AJOURNE'
];

// Route pour créer un nouveau dossier de crédit
app.post('/api/dossiers', async (req, res) => {
  const {
    reference_dossier,
    client_nom,
    client_telephone,
    type_emprunteur,
    revenu_mensuel_xaf,
    charges_mensuelles_xaf,
    montant_demande_xaf,
    duree_mois,
    taux_interet_annuel,
    objet_credit,
    garantie_proposee,
    statut_dossier,
    agent_id,
    analyste_id,
    chef_service_id
  } = req.body || {};

  if (!client_nom || !revenu_mensuel_xaf || !montant_demande_xaf || !duree_mois) {
    return res.status(400).json({
      success: false,
      message: 'client_nom, revenu_mensuel_xaf, montant_demande_xaf et duree_mois sont obligatoires.'
    });
  }

  const revenuNum = Number(revenu_mensuel_xaf);
  const chargesNum =
    charges_mensuelles_xaf !== undefined && charges_mensuelles_xaf !== ''
      ? Number(charges_mensuelles_xaf)
      : 0;
  const montantNum = Number(montant_demande_xaf);
  const dureeNum = Number(duree_mois);
  const tauxNum =
    taux_interet_annuel !== undefined && taux_interet_annuel !== ''
      ? Number(taux_interet_annuel)
      : 8.5;

  if (
    Number.isNaN(revenuNum) ||
    Number.isNaN(chargesNum) ||
    Number.isNaN(montantNum) ||
    Number.isNaN(dureeNum) ||
    Number.isNaN(tauxNum)
  ) {
    return res.status(400).json({
      success: false,
      message: 'Les montants, revenus, charges, durée et taux doivent être des nombres valides.'
    });
  }

  try {
    // Résolution sécurisée de agent_id (NOT NULL dans dossiers_credit)
    let agentFinal = Number(agent_id) || Number(req.user?.id) || null;

    if (!agentFinal) {
      const [agents] = await pool.query(
        `SELECT id FROM utilisateurs WHERE role = 'agent_client' ORDER BY id ASC LIMIT 1`
      );
      agentFinal = agents[0]?.id || null;
    }

    if (!agentFinal) {
      return res.status(400).json({
        success: false,
        message: 'Aucun utilisateur agent_client trouvé pour rattacher agent_id.'
      });
    }

    const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randPart = Math.floor(1000 + Math.random() * 9000);
    const refFinale = reference_dossier
      ? String(reference_dossier).trim()
      : `DOS-${datePart}-${randPart}`;

    const statutNettoye = statut_dossier
      ? String(statut_dossier).trim().toUpperCase()
      : 'NOUVEAU';
    const statutFinal = STATUTS_DOSSIER_AUTORISES.includes(statutNettoye)
      ? statutNettoye
      : 'NOUVEAU';

    const clientNomClean = String(client_nom).trim();

    const [result] = await pool.query(
      `INSERT INTO dossiers_credit (
        reference_dossier,
        client_nom,
        client_telephone,
        type_emprunteur,
        revenu_mensuel_xaf,
        charges_mensuelles_xaf,
        montant_demande_xaf,
        duree_mois,
        taux_interet_annuel,
        objet_credit,
        garantie_proposee,
        statut_dossier,
        agent_id,
        analyste_id,
        chef_service_id
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        refFinale,
        clientNomClean,
        client_telephone ? String(client_telephone).trim() : null,
        type_emprunteur ? String(type_emprunteur).trim() : null,
        revenuNum,
        chargesNum,
        montantNum,
        dureeNum,
        tauxNum,
        objet_credit ? String(objet_credit).trim() : null,
        garantie_proposee ? String(garantie_proposee).trim() : null,
        statutFinal,
        agentFinal,
        analyste_id || null,
        chef_service_id || null
      ]
    );

    res.status(201).json({
      success: true,
      message: 'Dossier de crédit créé avec succès.',
      dossier: {
        id: result.insertId,
        reference_dossier: refFinale,
        client_nom: clientNomClean,
        revenu_mensuel_xaf: revenuNum,
        charges_mensuelles_xaf: chargesNum,
        montant_demande_xaf: montantNum,
        duree_mois: dureeNum,
        taux_interet_annuel: tauxNum,
        statut_dossier: statutFinal,
        agent_id: agentFinal
      }
    });
  } catch (err) {
    console.error('Erreur POST /api/dossiers :', err.message);
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        success: false,
        message: 'Cette référence de dossier existe déjà.'
      });
    }
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la création du dossier de crédit.'
    });
  }
});

// Route pour mettre à jour le statut (et éventuellement l'analyste assigné) d'un dossier
app.patch('/api/dossiers/:id/statut', async (req, res) => {
  const { statut_dossier, analyste_id } = req.body || {};
  const statutNettoye = String(statut_dossier || '').trim().toUpperCase();

  if (!STATUTS_DOSSIER_AUTORISES.includes(statutNettoye)) {
    return res.status(400).json({
      success: false,
      message: 'Statut de dossier invalide.'
    });
  }

  try {
    const champs = ['statut_dossier = ?'];
    const valeurs = [statutNettoye];

    if (analyste_id !== undefined) {
      champs.push('analyste_id = ?');
      valeurs.push(analyste_id || null);
    }

    valeurs.push(req.params.id);

    const [result] = await pool.query(
      `UPDATE dossiers_credit SET ${champs.join(', ')} WHERE id = ?`,
      valeurs
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Dossier introuvable.'
      });
    }

    res.json({
      success: true,
      message: 'Statut du dossier mis à jour.',
      statut_dossier: statutNettoye
    });
  } catch (err) {
    console.error('Erreur PATCH /api/dossiers/:id/statut :', err.message);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la mise à jour du statut.'
    });
  }
});

// Route pour récupérer la liste des dossiers de crédit (avec dernière analyse Sylvie)
app.get('/api/dossiers', async (req, res) => {
  try {
    const { statut } = req.query || {};

    let sql = `
      SELECT
        d.id,
        d.reference_dossier,
        d.client_nom,
        d.client_telephone,
        d.type_emprunteur,
        d.revenu_mensuel_xaf,
        d.charges_mensuelles_xaf,
        d.montant_demande_xaf,
        d.duree_mois,
        d.taux_interet_annuel,
        d.objet_credit,
        d.garantie_proposee,
        d.statut_dossier,
        d.agent_id,
        d.analyste_id,
        d.chef_service_id,
        d.created_at,
        d.updated_at,
        a.score_sylvie,
        a.recommandation_sylvie,
        a.taux_endettement_pct,
        a.capacite_remboursement_xaf,
        a.mensualite_estimee_xaf
      FROM dossiers_credit d
      LEFT JOIN analyses_sylvie a
        ON a.id = (
          SELECT id
          FROM analyses_sylvie
          WHERE dossier_id = d.id
          ORDER BY id DESC
          LIMIT 1
        )
    `;

    const params = [];

    if (statut && String(statut).trim() !== '') {
      sql += ' WHERE d.statut_dossier = ?';
      params.push(String(statut).trim());
    }

    sql += ' ORDER BY d.created_at DESC, d.id DESC';

    const [dossiers] = await pool.query(sql, params);

    res.json({
      success: true,
      count: dossiers.length,
      dossiers
    });
  } catch (err) {
    console.error('Erreur GET /api/dossiers :', err.message);
    res.status(500).json({
      success: false,
      message: 'Erreur lors de la récupération des dossiers de crédit.'
    });
  }
});

app.listen(PORT, () => {
  console.log(`Serveur CreditSmart lancé sur http://localhost:${PORT}`);
});