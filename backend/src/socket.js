const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const { sendMessage } = require('./services/messageService');

let io;

function init(httpServer) {
  io = new Server(httpServer, {
    cors: { origin: process.env.CLIENT_URL },
  });

  // Authentification : le client envoie { auth: { token } }
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      socket.user = jwt.verify(token, process.env.JWT_SECRET); // { id, role }
      next();
    } catch (err) {
      next(new Error('Token invalide'));
    }
  });

  io.on('connection', (socket) => {
    // Chaque utilisateur a sa "salle" privée (plusieurs onglets possibles)
    socket.join(`user:${socket.user.id}`);

    // Le 2e argument "ack" renvoie le résultat à l'expéditeur
    socket.on('message:send', async (payload, ack) => {
      try {
        const { message, error } = await sendMessage(socket.user, payload || {});
        if (error) return ack?.({ ok: false, error });

        io.to(`user:${message.receiver_id}`).emit('message:new', message);
        io.to(`user:${message.sender_id}`).emit('message:new', message); // autres onglets
        ack?.({ ok: true, message });
      } catch (err) {
        console.error(err);
        ack?.({ ok: false, error: 'Erreur serveur' });
      }
    });
  });

  return io;
}

function getIO() {
  return io;
}

module.exports = { init, getIO };