const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');

function signToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '7d' }
  );
}

exports.register = async (req, res) => {
  const { full_name, phone, email, password, role, region, address, farm_name } = req.body;

  if (!full_name || !phone || !password) {
    return res.status(400).json({ message: 'Nom, téléphone et mot de passe requis' });
  }
  if (password.length < 6) {
    return res.status(400).json({ message: 'Mot de passe trop court (6 caractères min)' });
  }
  // Seuls farmer et buyer sont autorisés à l'inscription (jamais admin)
  const userRole = role === 'farmer' ? 'farmer' : 'buyer';

  const conn = await pool.getConnection();
  try {
    const [existing] = await conn.query(
      'SELECT id FROM users WHERE phone = ? OR (email IS NOT NULL AND email = ?)',
      [phone, email || null]
    );
    if (existing.length > 0) {
      return res.status(409).json({ message: 'Téléphone ou email déjà utilisé' });
    }

    const hash = await bcrypt.hash(password, 10);

    await conn.beginTransaction();
    const [result] = await conn.query(
      `INSERT INTO users (full_name, email, phone, password, role, region, address)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [full_name, email || null, phone, hash, userRole, region || null, address || null]
    );

    if (userRole === 'farmer') {
      await conn.query(
        'INSERT INTO farmer_profiles (user_id, farm_name) VALUES (?, ?)',
        [result.insertId, farm_name || null]
      );
    }
    await conn.commit();

    const user = { id: result.insertId, role: userRole };
    res.status(201).json({
      token: signToken(user),
      user: { id: user.id, full_name, phone, role: userRole },
    });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  } finally {
    conn.release();
  }
};

exports.login = async (req, res) => {
  const { phone, password } = req.body;
  if (!phone || !password) {
    return res.status(400).json({ message: 'Téléphone et mot de passe requis' });
  }
  try {
    const [rows] = await pool.query('SELECT * FROM users WHERE phone = ?', [phone]);
    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: 'Identifiants incorrects' });
    }
    res.json({
      token: signToken(user),
      user: { id: user.id, full_name: user.full_name, phone: user.phone, role: user.role },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

exports.me = async (req, res) => {
  const [rows] = await pool.query(
    'SELECT id, full_name, email, phone, role, region, address FROM users WHERE id = ?',
    [req.user.id]
  );
  if (!rows[0]) return res.status(404).json({ message: 'Utilisateur introuvable' });
  res.json(rows[0]);
};