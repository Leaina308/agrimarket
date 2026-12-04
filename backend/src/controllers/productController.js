const fs = require('fs');
const path = require('path');
const pool = require('../config/db');

function removeImage(imageUrl) {
  if (!imageUrl) return;
  const file = path.join(__dirname, '../..', imageUrl);
  fs.unlink(file, () => {}); // on ignore l'erreur si le fichier n'existe pas
}

// GET /api/products?search=&category=&region=&min_price=&max_price=&page=&limit=
exports.list = async (req, res) => {
  try {
    const { search, category, region, min_price, max_price } = req.query;
    const page = Math.max(parseInt(req.query.page) || 1, 1);
    const limit = Math.min(parseInt(req.query.limit) || 12, 50);
    const offset = (page - 1) * limit;

    const where = ['p.is_active = TRUE'];
    const params = [];

    if (search) {
      where.push('(p.name LIKE ? OR p.description LIKE ?)');
      params.push(`%${search}%`, `%${search}%`);
    }
    if (category) { where.push('p.category_id = ?'); params.push(category); }
    if (region)   { where.push('u.region = ?');      params.push(region); }
    if (min_price) { where.push('p.price >= ?');     params.push(min_price); }
    if (max_price) { where.push('p.price <= ?');     params.push(max_price); }

    const whereSql = where.join(' AND ');

    const [[{ total }]] = await pool.query(
      `SELECT COUNT(*) AS total
       FROM products p JOIN users u ON u.id = p.farmer_id
       WHERE ${whereSql}`,
      params
    );

    const [items] = await pool.query(
      `SELECT p.*, c.name AS category_name,
              u.full_name AS farmer_name, u.region AS farmer_region
       FROM products p
       JOIN users u ON u.id = p.farmer_id
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE ${whereSql}
       ORDER BY p.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({ items, page, limit, total, pages: Math.ceil(total / limit) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

// GET /api/products/:id
exports.getOne = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT p.*, c.name AS category_name,
              u.full_name AS farmer_name, u.region AS farmer_region, u.phone AS farmer_phone,
              fp.farm_name, fp.verified
       FROM products p
       JOIN users u ON u.id = p.farmer_id
       LEFT JOIN farmer_profiles fp ON fp.user_id = u.id
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.id = ? AND p.is_active = TRUE`,
      [req.params.id]
    );
    if (!rows[0]) return res.status(404).json({ message: 'Produit introuvable' });
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

// GET /api/products/mine  (agriculteur connecté)
exports.mine = async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT p.*, c.name AS category_name
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE p.farmer_id = ? AND p.is_active = TRUE
       ORDER BY p.created_at DESC`,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

// POST /api/products  (multipart/form-data)
exports.create = async (req, res) => {
  const { name, description, price, unit, stock, category_id } = req.body;

  if (!name || !price || !unit) {
    if (req.file) removeImage(`/uploads/${req.file.filename}`);
    return res.status(400).json({ message: 'Nom, prix et unité requis' });
  }
  if (Number(price) <= 0 || Number(stock || 0) < 0) {
    if (req.file) removeImage(`/uploads/${req.file.filename}`);
    return res.status(400).json({ message: 'Prix ou stock invalide' });
  }

  try {
    const imageUrl = req.file ? `/uploads/${req.file.filename}` : null;
    const [result] = await pool.query(
      `INSERT INTO products (farmer_id, category_id, name, description, price, unit, stock, image_url)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, category_id || null, name, description || null, price, unit, stock || 0, imageUrl]
    );
    res.status(201).json({ id: result.insertId, message: 'Produit publié' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

// PUT /api/products/:id  (modifie les champs envoyés)
exports.update = async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM products WHERE id = ? AND is_active = TRUE', [req.params.id]
    );
    const product = rows[0];
    if (!product) return res.status(404).json({ message: 'Produit introuvable' });

    if (product.farmer_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Ce produit ne vous appartient pas' });
    }

    const { name, description, price, unit, stock, category_id } = req.body;
    if (price !== undefined && Number(price) <= 0) {
      return res.status(400).json({ message: 'Prix invalide' });
    }
    if (stock !== undefined && Number(stock) < 0) {
      return res.status(400).json({ message: 'Stock invalide' });
    }

    let imageUrl = product.image_url;
    if (req.file) {
      removeImage(product.image_url);
      imageUrl = `/uploads/${req.file.filename}`;
    }

    await pool.query(
      `UPDATE products SET
         name = ?, description = ?, price = ?, unit = ?,
         stock = ?, category_id = ?, image_url = ?
       WHERE id = ?`,
      [
        name ?? product.name,
        description ?? product.description,
        price ?? product.price,
        unit ?? product.unit,
        stock ?? product.stock,
        category_id ?? product.category_id,
        imageUrl,
        product.id,
      ]
    );
    res.json({ message: 'Produit mis à jour' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

// PATCH /api/products/:id/stock  { "stock": 50 }
exports.updateStock = async (req, res) => {
  const stock = Number(req.body.stock);
  if (Number.isNaN(stock) || stock < 0) {
    return res.status(400).json({ message: 'Stock invalide' });
  }
  try {
    const [result] = await pool.query(
      'UPDATE products SET stock = ? WHERE id = ? AND farmer_id = ? AND is_active = TRUE',
      [stock, req.params.id, req.user.id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Produit introuvable ou non autorisé' });
    }
    res.json({ message: 'Stock mis à jour', stock });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

// DELETE /api/products/:id  (suppression "douce")
exports.remove = async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM products WHERE id = ?', [req.params.id]);
    const product = rows[0];
    if (!product) return res.status(404).json({ message: 'Produit introuvable' });

    if (product.farmer_id !== req.user.id && req.user.role !== 'admin') {
      return res.status(403).json({ message: 'Ce produit ne vous appartient pas' });
    }

    await pool.query('UPDATE products SET is_active = FALSE WHERE id = ?', [product.id]);
    res.json({ message: 'Produit retiré de la vente' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Erreur serveur' });
  }
};

// GET /api/categories
exports.categories = async (req, res) => {
  const [rows] = await pool.query('SELECT id, name FROM categories ORDER BY name');
  res.json(rows);
};