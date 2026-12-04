const pool = require('../config/db');

// Retourne { message } ou { error, status }
async function sendMessage(sender, { receiver_id, content, product_id }) {
  const receiverId = Number(receiver_id);
  const text = typeof content === 'string' ? content.trim() : '';

  if (!receiverId || !text) return { status: 400, error: 'Destinataire et message requis' };
  if (text.length > 2000) return { status: 400, error: 'Message trop long (2000 caractères max)' };
  if (receiverId === sender.id) return { status: 400, error: 'Vous ne pouvez pas vous écrire à vous-même' };

  const [rows] = await pool.query('SELECT id, role FROM users WHERE id = ?', [receiverId]);
  const receiver = rows[0];
  if (!receiver) return { status: 404, error: 'Destinataire introuvable' };

  // Au moins un des deux doit être agriculteur (ou admin)
  const involvesFarmer = [sender.role, receiver.role].some((r) => r === 'farmer' || r === 'admin');
  if (!involvesFarmer) return { status: 403, error: 'Conversation non autorisée' };

  const [result] = await pool.query(
    'INSERT INTO messages (sender_id, receiver_id, product_id, content) VALUES (?, ?, ?, ?)',
    [sender.id, receiverId, product_id || null, text]
  );

  const [saved] = await pool.query('SELECT * FROM messages WHERE id = ?', [result.insertId]);
  return { message: saved[0] };
}

module.exports = { sendMessage };