require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');                 // <- ne pas oublier
const pool = require('./config/db');
const http = require('http');
const { init: initSocket } = require('./socket');

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL }));
app.use(express.json());

// Fichiers images (doit être présent et avant le gestionnaire d'erreurs)
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/products', require('./routes/products'));
app.use('/api/categories', require('./routes/categories'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/deliveries', require('./routes/deliveries'));
app.use('/api/messages', require('./routes/messages'));
app.use('/api/payments', require('./routes/payments'));

app.get('/api/health', async (req, res) => {
  const [rows] = await pool.query('SELECT 1 AS ok');
  res.json({ status: 'ok', db: rows[0].ok });
});

// Gestionnaire d'erreurs : toujours en dernier, juste avant listen
app.use((err, req, res, next) => {
  console.error(err.message);
  res.status(400).json({ message: err.message });
});

const server = http.createServer(app);
initSocket(server);

server.listen(process.env.PORT, () =>
  console.log(`Serveur sur http://localhost:${process.env.PORT}`)
);