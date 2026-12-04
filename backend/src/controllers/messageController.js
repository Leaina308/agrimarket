const pool = require('../config/db');
const { sendMessage } = require('../services/messageService');
const { getIO } = require('../socket');

// GET /api/messages/conversations : liste des conversations
exports.conversations = async (req, res) => {
  try {
    const me = req.user.id;
    const [rows] = await pool.query(
      `SELECT u.id AS user_id, u.full_name, u.role,
              m.content AS last_message, m.created_at AS last_at,
              (SELECT COUNT(*) FROM messages x
               WHERE x.sender_id = u.id AND x.receiver_id = ? AND x.is_read = FALSE) AS unread
       FROM users u
       JOIN messages m ON m.id = (
         SELECT MAX(id) FROM messages
         WHERE (sender_id = ? AND receiver_id = u.id)
            OR (sender_id = u.id AND receiver_id = ?)
       )
       WHERE u.id <> ?
       ORDER BY m.created_at DESC`,
      [me, me, me, me]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

// GET /api/messages/with/:userId?before=ID&limit=50 : historique + marque comme lu
exports.history = async (req, res) => {
  try {
    const me = req.user.id;
    const other = Number(req.params.userId);
    const limit = Math.min(parseInt(req.query.limit) || 50, 100);
    const before = Number(req.query.before) || null;

    const params = [me, other, other, me];
    let beforeSql = '';
    if (before) { beforeSql = 'AND id < ?'; params.push(before); }
    params.push(limit);

    const [rows] = await pool.query(
      `SELECT * FROM messages
       WHERE ((sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?))
       ${beforeSql}
       ORDER BY id DESC LIMIT ?`,
      params
    );

    await pool.query(
      'UPDATE messages SET is_read = TRUE WHERE sender_id = ? AND receiver_id = ? AND is_read = FALSE',
      [other, me]
    );

    res.json(rows.reverse()); // du plus ancien au plus récent
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

// POST /api/messages : envoi via HTTP (secours si le socket est coupé)
exports.send = async (req, res) => {
  try {
    const { message, error, status } = await sendMessage(req.user, req.body || {});
    if (error) return res.status(status).json({ message: error });

    const io = getIO();
    if (io) {
      io.to(`user:${message.receiver_id}`).emit('message:new', message);
      io.to(`user:${message.sender_id}`).emit('message:new', message);
    }
    res.status(201).json(message);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

// GET /api/messages/unread-count : pastille de notification
exports.unreadCount = async (req, res) => {
  const [[row]] = await pool.query(
    'SELECT COUNT(*) AS count FROM messages WHERE receiver_id = ? AND is_read = FALSE',
    [req.user.id]
  );
  res.json({ count: row.count });
};