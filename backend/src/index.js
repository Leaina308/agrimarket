require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const pool = require('./config/db');
const app = express();
app.use(cors({ origin: process.env.CLIENT_URL }));
app.use(express.json());
app.use('uploads', express.static(path.join(__dirname, './uploads')));
app.get('/api/test', async (req, res) => {
    const [rows] = await pool.query('SELECT 1 AS ok');
    res.json({ status: 'ok', db: rows[0].ok });
});
app.listen(process.env.PORT, () => {
    console.log(`Le serveur execute sur http://localhost:${process.env.PORT}`);
});