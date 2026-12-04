const simulation = require('./simulation');

const PROVIDERS = {
  mvola: ['034', '038'],
  orange_money: ['032', '037'],
  airtel_money: ['033'],
};

function isSimulation() {
  return (process.env.PAYMENT_MODE || 'simulation') === 'simulation';
}

function validatePhone(provider, phone) {
  if (!/^03[2-8]\d{7}$/.test(phone)) return 'Numéro invalide (ex : 0341234567)';
  if (!PROVIDERS[provider].includes(phone.slice(0, 3))) {
    return `Ce numéro ne correspond pas à ${provider}`;
  }
  return null;
}

function getProvider(name) {
  if (isSimulation()) return simulation;
  // Plus tard : return require(`./${name}`); avec mvola.js, orange_money.js, airtel_money.js
  throw new Error('Opérateur réel non configuré');
}

module.exports = { PROVIDERS, isSimulation, validatePhone, getProvider };
