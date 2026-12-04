// Simule un opérateur : crée une référence, le résultat est donné ensuite
// par POST /api/payments/:id/simulate (voir le contrôleur)
async function initiate({ amount, phone, reference }) {
  return {
    transaction_ref: `SIM-${reference}-${Date.now()}`,
    status: 'pending', // l'utilisateur doit "valider sur son téléphone"
  };
}

module.exports = { initiate };