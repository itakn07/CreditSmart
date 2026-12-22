import sys
import json
import numpy as np
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import LogisticRegression


def calculer_mensualite(montant, duree, taux_annuel=8.5):
    m = max(0.0, float(montant or 0))
    n = max(1, int(duree or 1))
    r = float(taux_annuel or 0) / 100.0 / 12.0
    if m <= 0:
        return 0.0
    if r == 0:
        return m / n
    facteur = (1 + r) ** n
    return (m * r * facteur) / (facteur - 1)


def entrainer_modele():
    # Colonnes : [taux_endettement_pct, ratio_montant_revenu_annuel, duree_mois]
    # Cible : 1 = risque élevé / défaut probable, 0 = dossier sain
    X_train = np.array([
        [18.0, 0.4, 12],
        [22.0, 0.6, 24],
        [25.0, 0.5, 18],
        [28.0, 0.8, 24],
        [30.0, 0.7, 36],
        [32.0, 0.9, 24],
        [36.0, 1.4, 36],
        [42.0, 1.8, 48],
        [48.0, 2.2, 48],
        [55.0, 2.5, 60],
        [62.0, 3.0, 60],
        [70.0, 3.5, 72],
    ])
    y_train = np.array([0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 1, 1])

    modele = make_pipeline(
        StandardScaler(),
        LogisticRegression(C=0.5, max_iter=1000)
    )
    modele.fit(X_train, y_train)
    return modele


def predire_dossier(dossier, te_max=33.0):
    revenu = max(1.0, float(dossier.get("revenu", 0) or 0))
    charges = max(0.0, float(dossier.get("charges", 0) or 0))
    montant = max(0.0, float(dossier.get("montant", 0) or 0))
    duree = max(1, int(dossier.get("duree", 24) or 24))
    taux_annuel = float(dossier.get("taux_annuel", 8.5) or 8.5)

    mensualite = calculer_mensualite(montant, duree, taux_annuel)
    charges_totales = charges + mensualite
    te = (charges_totales / revenu) * 100.0
    reste_a_vivre = revenu - charges_totales
    ratio_annuel = montant / (revenu * 12.0)

    modele = entrainer_modele()
    features = np.array([[te, ratio_annuel, duree]])
    proba_risque = float(modele.predict_proba(features)[0][1])

    # Score nuancé : combinaison régression logistique (calibrée) + garde-fou endettement
    score_ml = (1.0 - proba_risque) * 100.0
    penalite_te = max(0.0, (te - te_max) * 1.2)
    score_sante = int(round(max(0.0, min(100.0, score_ml - penalite_te))))

    if proba_risque >= 0.70 or te > te_max + 15 or reste_a_vivre < 0:
        risque = "Fort"
        recommandation = "Refusé"
    elif proba_risque >= 0.35 or te > te_max or reste_a_vivre < 50000:
        risque = "Moyen"
        recommandation = "Accordé sous conditions"
    else:
        risque = "Faible"
        recommandation = "Accordé"

    return {
        "moteur": "scikit-learn LogisticRegression (StandardScaler)",
        "mensualite": int(round(mensualite)),
        "te_pct": round(te, 1),
        "te_max_pct": te_max,
        "reste_a_vivre_xaf": int(round(reste_a_vivre)),
        "probabilite_risque": round(proba_risque, 3),
        "score_ia": score_sante,
        "risque": risque,
        "recommandation": recommandation
    }


def analyser_stress_plus(dossier, choc_revenu_pct=15.0, choc_taux_pts=2.0, te_max=33.0):
    revenu_init = max(1.0, float(dossier.get("revenu", 0) or 0))
    charges_init = max(0.0, float(dossier.get("charges", 0) or 0))
    montant = max(0.0, float(dossier.get("montant", 0) or 0))
    duree = max(1, int(dossier.get("duree", 24) or 24))
    taux_base = float(dossier.get("taux_annuel", 8.5) or 8.5)

    choc_rev = max(0.0, float(choc_revenu_pct or 0))
    choc_taux = max(0.0, float(choc_taux_pts or 0))

    revenu_stresse = revenu_init * (1.0 - choc_rev / 100.0)
    taux_stresse = taux_base + choc_taux

    mensualite_stressee = calculer_mensualite(montant, duree, taux_stresse)
    te_stresse = ((charges_init + mensualite_stressee) / max(1.0, revenu_stresse)) * 100.0
    marge_securite = revenu_stresse - (charges_init + mensualite_stressee)

    ratio_annuel_stresse = montant / max(1.0, revenu_stresse * 12.0)
    modele = entrainer_modele()
    proba_choc = float(modele.predict_proba(np.array([[te_stresse, ratio_annuel_stresse, duree]]))[0][1])

    score_ml_plus = (1.0 - proba_choc) * 100.0
    penalite_te_plus = max(0.0, (te_stresse - te_max) * 1.2)
    score_plus = int(round(max(0.0, min(100.0, score_ml_plus - penalite_te_plus))))

    if te_stresse > te_max + 15 or marge_securite < 0 or proba_choc >= 0.70:
        avis_expert = "Défavorable sous stress"
        conditions = "Montant trop élevé ou marge insuffisante en cas de choc : réduire le montant ou exiger une garantie solide."
    elif te_stresse > te_max or marge_securite < 50000 or proba_choc >= 0.35:
        avis_expert = "Favorable sous conditions"
        conditions = f"Allonger la durée ou limiter le montant pour maintenir un TE stressé <= {te_max}%."
    else:
        avis_expert = "Favorable"
        conditions = "Aucune condition particulière exigée ; dossier résilient au scénario de stress."

    return {
        "moteur": "scikit-learn LogisticRegression + Stress Test",
        "choc_revenu_pct": round(choc_rev, 1),
        "choc_taux_pts": round(choc_taux, 1),
        "taux_endettement_stresse_pct": round(te_stresse, 1),
        "marge_securite_xaf": int(round(marge_securite)),
        "probabilite_risque_stresse": round(proba_choc, 3),
        "score_sylvie_plus": score_plus,
        "avis_expert": avis_expert,
        "conditions_proposees": conditions
    }


if __name__ == "__main__":
    default_payload = {
        "mode": "sylvie",
        "revenu": 450000,
        "charges": 50000,
        "montant": 1500000,
        "duree": 24,
        "taux_annuel": 8.5
    }
    raw = sys.argv[1] if len(sys.argv) > 1 else json.dumps(default_payload)
    data = json.loads(raw)

    if data.get("mode") == "plus":
        res_out = analyser_stress_plus(
            data,
            choc_revenu_pct=data.get("choc_revenu_pct", 15.0),
            choc_taux_pts=data.get("choc_taux_pts", 2.0)
        )
    else:
        res_out = predire_dossier(data)

    print(json.dumps(res_out, ensure_ascii=False))