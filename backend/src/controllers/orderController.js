const pool = require('../config/db');

// POST /api/orders
exports.create = async (req, res) => {
  const { delivery_address, items } = req.body || {};

  if (!delivery_address || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ message: 'Adresse et produits requis' });
  }
  for (const it of items) {
    if (!it.product_id || !(Number(it.quantity) > 0)) {
      return res.status(400).json({ message: 'Produit ou quantité invalide' });
    }
  }

  const merged = new Map();
  for (const it of items) {
    const id = Number(it.product_id);
    merged.set(id, (merged.get(id) || 0) + Number(it.quantity));
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    let total = 0;
    const lines = [];
    const ids = [...merged.keys()].sort((a, b) => a - b);

    for (const productId of ids) {
      const quantity = merged.get(productId);
      const [rows] = await conn.query(
        'SELECT id, farmer_id, name, price, stock FROM products WHERE id = ? AND is_active = TRUE FOR UPDATE',
        [productId]
      );
      const product = rows[0];

      if (!product) {
        await conn.rollback();
        return res.status(404).json({ message: `Produit ${productId} introuvable` });
      }
      if (product.farmer_id === req.user.id) {
        await conn.rollback();
        return res.status(400).json({ message: 'Vous ne pouvez pas acheter vos propres produits' });
      }
      if (Number(product.stock) < quantity) {
        await conn.rollback();
        return res.status(409).json({
          message: `Stock insuffisant pour "${product.name}" (disponible : ${product.stock})`,
        });
      }

      total += Number(product.price) * quantity;
      lines.push({ product, quantity });
    }

    const [orderResult] = await conn.query(
      'INSERT INTO orders (buyer_id, total, delivery_address) VALUES (?, ?, ?)',
      [req.user.id, total, delivery_address]
    );
    const orderId = orderResult.insertId;

    for (const { product, quantity } of lines) {
      await conn.query(
        `INSERT INTO order_items (order_id, product_id, farmer_id, quantity, unit_price)
         VALUES (?, ?, ?, ?, ?)`,
        [orderId, product.id, product.farmer_id, quantity, product.price]
      );
      await conn.query('UPDATE products SET stock = stock - ? WHERE id = ?', [quantity, product.id]);
    }

    await conn.commit();
    res.status(201).json({ id: orderId, total, status: 'pending', message: 'Commande créée' });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  } finally {
    conn.release();
  }
};

// GET /api/orders/mine
exports.mine = async (req, res) => {
  try {
    const [orders] = await pool.query(
      'SELECT * FROM orders WHERE buyer_id = ? ORDER BY created_at DESC',
      [req.user.id]
    );
    for (const o of orders) {
      const [items] = await pool.query(
        `SELECT oi.*, p.name, p.unit
         FROM order_items oi JOIN products p ON p.id = oi.product_id
         WHERE oi.order_id = ?`,
        [o.id]
      );
      o.items = items;
    }
    res.json(orders);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

// GET /api/orders/received
exports.received = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT o.id AS order_id, o.status, o.delivery_address, o.created_at,
              u.full_name AS buyer_name, u.phone AS buyer_phone,
              oi.quantity, oi.unit_price, p.name AS product_name, p.unit
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       JOIN users u ON u.id = o.buyer_id
       JOIN products p ON p.id = oi.product_id
       WHERE oi.farmer_id = ?
       ORDER BY o.created_at DESC`,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

// GET /api/orders/:id
exports.getOne = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM orders WHERE id = ?', [req.params.id]);
    const order = rows[0];
    if (!order) return res.status(404).json({ message: 'Commande introuvable' });

    const [items] = await pool.query(
      `SELECT oi.*, p.name, p.unit
       FROM order_items oi JOIN products p ON p.id = oi.product_id
       WHERE oi.order_id = ?`,
      [order.id]
    );

    const isBuyer = order.buyer_id === req.user.id;
    const isFarmer = items.some((i) => i.farmer_id === req.user.id);
    if (!isBuyer && !isFarmer && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Accès refusé' });
    }

    order.items = items;
    res.json(order);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

// PATCH /api/orders/:id/status
exports.updateStatus = async (req, res) => {
  const { status } = req.body || {};
  const allowed = ['confirmed', 'shipped', 'delivered', 'cancelled'];
  if (!allowed.includes(status)) {
    return res.status(400).json({ message: `Statut invalide (${allowed.join(', ')})` });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [rows] = await conn.query('SELECT * FROM orders WHERE id = ? FOR UPDATE', [req.params.id]);
    const order = rows[0];
    if (!order) {
      await conn.rollback();
      return res.status(404).json({ message: 'Commande introuvable' });
    }

    const [items] = await conn.query('SELECT * FROM order_items WHERE order_id = ?', [order.id]);
    const isFarmer = items.some((i) => i.farmer_id === req.user.id);
    if (!isFarmer && req.user.role !== 'admin') {
      await conn.rollback();
      return res.status(403).json({ message: 'Accès refusé' });
    }
    if (['delivered', 'cancelled'].includes(order.status)) {
      await conn.rollback();
      return res.status(409).json({ message: `Commande déjà ${order.status}` });
    }

    if (status === 'cancelled') {
      for (const it of items) {
        await conn.query('UPDATE products SET stock = stock + ? WHERE id = ?', [it.quantity, it.product_id]);
      }
    }

    await conn.query('UPDATE orders SET status = ? WHERE id = ?', [status, order.id]);
    await conn.commit();
    res.json({ message: 'Statut mis à jour', status });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  } finally {
    conn.release();
  }
};

// PATCH /api/orders/:id/cancel (acheteur, si "pending")
exports.cancel = async (req, res) => {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [rows] = await conn.query(
      'SELECT * FROM orders WHERE id = ? AND buyer_id = ? FOR UPDATE',
      [req.params.id, req.user.id]
    );
    const order = rows[0];
    if (!order) {
      await conn.rollback();
      return res.status(404).json({ message: 'Commande introuvable' });
    }
    if (order.status !== 'pending') {
      await conn.rollback();
      return res.status(409).json({ message: 'Seule une commande en attente peut être annulée' });
    }

    const [items] = await conn.query('SELECT * FROM order_items WHERE order_id = ?', [order.id]);
    for (const it of items) {
      await conn.query('UPDATE products SET stock = stock + ? WHERE id = ?', [it.quantity, it.product_id]);
    }
    await conn.query("UPDATE orders SET status = 'cancelled' WHERE id = ?", [order.id]);

    await conn.commit();
    res.json({ message: 'Commande annulée' });
  } catch (err) {
    await conn.rollback();
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  } finally {
    conn.release();
  }
};