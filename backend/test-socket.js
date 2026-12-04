const { io } = require('socket.io-client');
const URL = 'http://localhost:5000';

async function login(phone, password) {
  const r = await fetch(`${URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone, password }),
  });
  return r.json();
}

const connected = (s) => new Promise((ok) => s.on('connect', ok));

(async () => {
  const farmer = await login('0341234567', '123456');
  const buyer = await login('0329876543', '123456');

  const sFarmer = io(URL, { auth: { token: farmer.token } });
  const sBuyer = io(URL, { auth: { token: buyer.token } });
  await Promise.all([connected(sFarmer), connected(sBuyer)]);
  console.log('Les deux utilisateurs sont connectés');

  sFarmer.on('message:new', (m) => {
    if (m.sender_id !== buyer.user.id) return;
    console.log('Le farmer a reçu :', m.content);
    sFarmer.emit(
      'message:send',
      { receiver_id: buyer.user.id, content: 'Oui, 95 kg disponibles !' },
      (res) => console.log('Réponse du farmer envoyée :', res.ok)
    );
  });
  sBuyer.on('message:new', (m) => {
    if (m.sender_id === farmer.user.id) console.log("L'acheteur a reçu :", m.content);
  });

  sBuyer.emit(
    'message:send',
    { receiver_id: farmer.user.id, content: 'Bonjour, les tomates sont encore disponibles ?', product_id: 1 },
    (res) => console.log('Envoi acheteur :', res)
  );

  setTimeout(() => process.exit(0), 2500);
})();