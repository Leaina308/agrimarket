const pool = require('../config/db');

const STATUSES = ['preparing', 'in_transit', 'delivered', 'failed'];

// Retourne la commande + ses lignes, ou null
async function loadOrder(conn, orderId) {
  const [rows] = await conn.query('SELECT * FROM orders WHERE id = ? FOR UPDATE', [orderId]);
  if (!rows[0]) return null;
  const [items] = await conn.query('SELECT farmer_id FROM order_items WHERE order_id = ?', [orderId]);
  return { order: rows[0], items };
}

function canManage(user, items) {
  return user.role === 'admin' || items.some((i) => i.farmer_id === user.id);
}

// POST /api/deliveries
// body: { order_id, carrier_name, carrier_phone, estimated_date }
exports.create = async (req, res) => {
  const { order_id, carrier_name, carrier_phone, estimated_date } = req.body || {};
  if (!order_id) return res.status(400).json({ message: 'order_id requis' });

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const data = await loadOrder(conn, order_id);
    if (!data) {
      await conn.rollback();
      return res.status(404).json({ message: 'Commande introuvable' });
    }
    if (!canManage(req.user, data.items)) {
      await conn.rollback();
      return res.status(403).json({ message: 'Accès refusé' });
    }
    if (!['confirmed', 'paid'].includes(data.order.status)) {
      await conn.rollback();
      return res.status(409).json({
        message: 'La commande doit être confirmée ou payée avant d\'organiser la livraison',
      });
    }

    const [existing] = await conn.query('SELECT id FROM deliveries WHERE order_id = ?', [order_id]);
    if (existing.length > 0) {
      await conn.rollback();
      return res.status(409).json({ message: 'Une livraison existe déjà pour cette commande' });
    }

    const [result] = await conn.query(
      `INSERT INTO deliveries (order_id, carrier_name, carrier_phone, estimated_date)
       VALUES (?, ?, ?, ?)`,
      [order_id, carrier_name || null, carrier_phone || null, estimated_date || null]
    );

    await conn.commit();
    res.status(201).json({ id: result.insertId, status: 'preparing', message: 'Livraison créée' });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  } finally {
    conn.release();
  }
};

// PATCH /api/deliveries/:id
// body: { status?, carrier_name?, carrier_phone?, estimated_date? }
exports.update = async (req, res) => {
  const { status, carrier_name, carrier_phone, estimated_date } = req.body || {};
  if (status !== undefined && !STATUSES.includes(status)) {
    return res.status(400).json({ message: `Statut invalide (${STATUSES.join(', ')})` });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [dRows] = await conn.query('SELECT * FROM deliveries WHERE id = ? FOR UPDATE', [req.params.id]);
    const delivery = dRows[0];
    if (!delivery) {
      await conn.rollback();
      return res.status(404).json({ message: 'Livraison introuvable' });
    }

    const data = await loadOrder(conn, delivery.order_id);
    if (!canManage(req.user, data.items)) {
      await conn.rollback();
      return res.status(403).json({ message: 'Accès refusé' });
    }
    if (delivery.status === 'delivered') {
      await conn.rollback();
      return res.status(409).json({ message: 'Livraison déjà terminée' });
    }
    if (data.order.status === 'cancelled') {
      await conn.rollback();
      return res.status(409).json({ message: 'Commande annulée' });
    }

    await conn.query(
      `UPDATE deliveries SET
         status = ?, carrier_name = ?, carrier_phone = ?, estimated_date = ?
       WHERE id = ?`,
      [
        status ?? delivery.status,
        carrier_name ?? delivery.carrier_name,
        carrier_phone ?? delivery.carrier_phone,
        estimated_date ?? delivery.estimated_date,
        delivery.id,
      ]
    );

    // Synchronisation du statut de la commande
    if (status === 'in_transit') {
      await conn.query("UPDATE orders SET status = 'shipped' WHERE id = ?", [delivery.order_id]);
    } else if (status === 'delivered') {
      await conn.query("UPDATE orders SET status = 'delivered' WHERE id = ?", [delivery.order_id]);
    }

    await conn.commit();
    res.json({ message: 'Livraison mise à jour', status: status ?? delivery.status });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  } finally {
    conn.release();
  }
};

// GET /api/deliveries/order/:orderId : suivi (acheteur, farmer concerné, admin)
exports.getByOrder = async (req, res) => {
  try {
    const [oRows] = await pool.query('SELECT * FROM orders WHERE id = ?', [req.params.orderId]);
    const order = oRows[0];
    if (!order) return res.status(404).json({ message: 'Commande introuvable' });

    const [items] = await pool.query('SELECT farmer_id FROM order_items WHERE order_id = ?', [order.id]);
    const isBuyer = order.buyer_id === req.user.id;
    if (!isBuyer && !canManage(req.user, items)) {
      return res.status(403).json({ message: 'Accès refusé' });
    }

    const [rows] = await pool.query('SELECT * FROM deliveries WHERE order_id = ?', [order.id]);
    if (!rows[0]) return res.status(404).json({ message: 'Aucune livraison pour cette commande' });

    res.json({ ...rows[0], order_status: order.status });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

// GET /api/deliveries/mine : livraisons des commandes de l'agriculteur
exports.mine = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT DISTINCT d.*, o.delivery_address, u.full_name AS buyer_name, u.phone AS buyer_phone
       FROM deliveries d
       JOIN orders o ON o.id = d.order_id
       JOIN users u ON u.id = o.buyer_id
       JOIN order_items oi ON oi.order_id = o.id
       WHERE oi.farmer_id = ?
       ORDER BY d.updated_at DESC`,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};