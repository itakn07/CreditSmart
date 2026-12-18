const pool = require('./db');

async function testerConnexion() {
  try {
    const [rows] = await pool.query('SELECT 1 + 1 AS resultat');
    console.log('Connexion MySQL OK ! Résultat :', rows[0].resultat);
    process.exit(0);
  } catch (erreur) {
    console.error('Erreur de connexion MySQL :', erreur.message);
    process.exit(1);
  }
}

testerConnexion();