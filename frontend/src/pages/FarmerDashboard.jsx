import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { imageUrl, errorMessage } from '../api/axios';

const EMPTY = { name: '', description: '', price: '', unit: 'kg', stock: '', category_id: '' };

function StockEditor({ product, onSave }) {
  const [value, setValue] = useState(Number(product.stock));
  return (
    <div className="row">
      <input type="number" min="0" value={value} onChange={(e) => setValue(e.target.value)} />
      <button onClick={() => onSave(product.id, value)}>OK</button>
    </div>
  );
}

export default function FarmerDashboard() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [image, setImage] = useState(null);
  const [fileKey, setFileKey] = useState(0);
  const [editingId, setEditingId] = useState(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);

  const load = () =>
    api.get('/products/mine')
      .then((r) => setProducts(r.data))
      .catch((err) => setError(errorMessage(err)));

  useEffect(() => {
    load();
    api.get('/categories').then((r) => setCategories(r.data)).catch(() => {});
  }, []);

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const reset = () => {
    setForm(EMPTY);
    setImage(null);
    setEditingId(null);
    setFileKey((k) => k + 1);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      const data = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (v !== '' && v !== null) data.append(k, v); // les champs vides ne sont pas envoyés
      });
      if (image) data.append('image', image);

      if (editingId) await api.put(`/products/${editingId}`, data);
      else await api.post('/products', data);

      setInfo(editingId ? 'Produit mis à jour ✔' : 'Produit publié ✔');
      reset();
      load();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const startEdit = (p) => {
    setEditingId(p.id);
    setForm({
      name: p.name, description: p.description || '', price: Number(p.price),
      unit: p.unit, stock: Number(p.stock), category_id: p.category_id || '',
    });
    setImage(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const saveStock = async (id, stock) => {
    setError('');
    setInfo('');
    try {
      await api.patch(`/products/${id}/stock`, { stock: Number(stock) });
      setInfo('Stock mis à jour ✔');
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const remove = async (p) => {
    if (!window.confirm(`Retirer « ${p.name} » de la vente ?`)) return;
    try {
      await api.delete(`/products/${p.id}`);
      if (editingId === p.id) reset();
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  return (
    <div>
      <div className="row between">
        <h1>Mon espace agriculteur</h1>
        <Link to="/farmer/orders" className="btn-link solid">Commandes reçues</Link>
      </div>

      {error && <p className="error">{error}</p>}
      {info && <p className="success">{info}</p>}

      <div className="card">
        <h2>{editingId ? 'Modifier le produit' : 'Publier un produit'}</h2>
        <form onSubmit={handleSubmit}>
          <label>Nom</label>
          <input name="name" value={form.name} onChange={change} required />

          <label>Description</label>
          <input name="description" value={form.description} onChange={change} />

          <label>Prix (Ar)</label>
          <input name="price" type="number" min="1" value={form.price} onChange={change} required />

          <label>Unité</label>
          <select name="unit" value={form.unit} onChange={change}>
            <option value="kg">kg</option>
            <option value="sac">sac</option>
            <option value="pièce">pièce</option>
            <option value="litre">litre</option>
          </select>

          <label>Stock</label>
          <input name="stock" type="number" min="0" value={form.stock} onChange={change} required />

          <label>Catégorie</label>
          <select name="category_id" value={form.category_id} onChange={change}>
            <option value="">— Aucune —</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>

          <label>Image (jpg, png, webp, 2 Mo max){editingId && ' — laisser vide pour garder l\'actuelle'}</label>
          <input key={fileKey} type="file" accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setImage(e.target.files[0] || null)} />

          <div className="row">
            <button type="submit" disabled={loading}>
              {loading ? 'Envoi...' : editingId ? 'Enregistrer' : 'Publier'}
            </button>
            {editingId && <button type="button" className="secondary" onClick={reset}>Annuler</button>}
          </div>
        </form>
      </div>

      <h2>Mes produits ({products.length})</h2>
      {products.length === 0 && <p>Aucun produit publié pour l'instant.</p>}

      <div className="grid">
        {products.map((p) => (
          <div className="card product" key={p.id}>
            {p.image_url
              ? <img src={imageUrl(p.image_url)} alt={p.name} />
              : <div className="no-image">🌱</div>}
            <h3>{p.name}</h3>
            <p className="price">{Number(p.price).toLocaleString('fr-FR')} Ar / {p.unit}</p>
            <p className="muted">{p.category_name || 'Sans catégorie'}</p>
            <label>Stock ({p.unit})</label>
            <StockEditor key={`${p.id}-${p.stock}`} product={p} onSave={saveStock} />
            <div className="row">
              <button className="secondary" onClick={() => startEdit(p)}>Modifier</button>
              <button className="danger" onClick={() => remove(p)}>Retirer</button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
