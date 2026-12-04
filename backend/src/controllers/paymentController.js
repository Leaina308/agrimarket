const pool = require('../config/db');
const { PROVIDERS, isSimulation, validatePhone, getProvider } = require('../services/payment');

// Applique le résultat d'un paiement (utilisé par la simulation et, plus tard, par les webhooks)
async function applyResult(paymentId, result) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [rows] = await conn.query('SELECT * FROM payments WHERE id = ? FOR UPDATE', [paymentId]);
    const payment = rows[0];
    if (!payment || payment.status !== 'pending') {
      await conn.rollback();
      return null; // déjà traité : on ignore (protège contre les doubles notifications)
    }

    await conn.query('UPDATE payments SET status = ? WHERE id = ?', [result, paymentId]);
    if (result === 'success') {
      await conn.query("UPDATE orders SET status = 'paid' WHERE id = ? AND status = 'pending'", [
        payment.order_id,
      ]);
    }

    await conn.commit();
    return { ...payment, status: result };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

// POST /api/payments  { order_id, provider, phone }
exports.initiate = async (req, res) => {
  const { order_id, provider, phone } = req.body || {};

  if (!order_id || !PROVIDERS[provider]) {
    return res.status(400).json({ message: `Opérateur invalide (${Object.keys(PROVIDERS).join(', ')})` });
  }
  const phoneError = validatePhone(provider, String(phone || ''));
  if (phoneError) return res.status(400).json({ message: phoneError });

  const conn = await pool.getConnection();
  let paymentId;
  let order;
  try {
    await conn.beginTransaction();

    const [oRows] = await conn.query(
      'SELECT * FROM orders WHERE id = ? AND buyer_id = ? FOR UPDATE',
      [order_id, req.user.id]
    );
    order = oRows[0];
    if (!order) {
      await conn.rollback();
      return res.status(404).json({ message: 'Commande introuvable' });
    }
    if (order.status !== 'pending') {
      await conn.rollback();
      return res.status(409).json({ message: 'Cette commande ne peut plus être payée' });
    }

    const [existing] = await conn.query(
      "SELECT id FROM payments WHERE order_id = ? AND status IN ('pending','success')",
      [order.id]
    );
    if (existing.length > 0) {
      await conn.rollback();
      return res.status(409).json({ message: 'Un paiement est déjà en cours ou effectué' });
    }

    const [result] = await conn.query(
      'INSERT INTO payments (order_id, provider, phone, amount) VALUES (?, ?, ?, ?)',
      [order.id, provider, phone, order.total] // montant pris en base
    );
    paymentId = result.insertId;
    await conn.commit();
  } catch (err) {
    await conn.rollback();
    console.error(err);
    return res.status(500).json({ message: 'Erreur serveur' });
  } finally {
    conn.release();
  }

  // Appel à l'opérateur, hors transaction
  try {
    const op = getProvider(provider);
    const out = await op.initiate({ amount: order.total, phone, reference: `ORD${order.id}-PAY${paymentId}` });
    await pool.query('UPDATE payments SET transaction_ref = ? WHERE id = ?', [out.transaction_ref, paymentId]);

    res.status(201).json({
      id: paymentId,
      status: 'pending',
      amount: order.total,
      provider,
      mode: isSimulation() ? 'simulation' : 'live',
      message: 'Validez le paiement sur votre téléphone',
    });
  } catch (err) {
    console.error(err);
    await pool.query("UPDATE payments SET status = 'failed' WHERE id = ?", [paymentId]);
    res.status(502).json({ message: 'Échec de la demande de paiement' });
  }
};

// POST /api/payments/:id/simulate  { result: "success" | "failed" }  (simulation uniquement)
exports.simulate = async (req, res) => {
  if (!isSimulation()) return res.status(404).json({ message: 'Introuvable' });

  const { result } = req.body || {};
  if (!['success', 'failed'].includes(result)) {
    return res.status(400).json({ message: 'result doit être "success" ou "failed"' });
  }

  try {
    const [rows] = await pool.query(
      `SELECT p.id FROM payments p JOIN orders o ON o.id = p.order_id
       WHERE p.id = ? AND o.buyer_id = ?`,
      [req.params.id, req.user.id]
    );
    if (!rows[0]) return res.status(404).json({ message: 'Paiement introuvable' });

    const done = await applyResult(rows[0].id, result);
    if (!done) return res.status(409).json({ message: 'Paiement déjà traité' });
    res.json({ message: 'Résultat appliqué', status: done.status });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

// GET /api/payments/order/:orderId : paiements d'une commande (acheteur ou admin)
exports.byOrder = async (req, res) => {
  try {
    const [oRows] = await pool.query('SELECT buyer_id FROM orders WHERE id = ?', [req.params.orderId]);
    if (!oRows[0]) return res.status(404).json({ message: 'Commande introuvable' });
    if (oRows[0].buyer_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Accès refusé' });
    }
    const [rows] = await pool.query(
      'SELECT id, provider, phone, amount, status, transaction_ref, created_at FROM payments WHERE order_id = ? ORDER BY id DESC',
      [req.params.orderId]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

exports.applyResult = applyResult;