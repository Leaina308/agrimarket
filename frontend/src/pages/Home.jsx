import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { imageUrl, errorMessage } from '../api/axios';

export default function Home() {
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/categories').then((r) => setCategories(r.data)).catch(() => {});
  }, []);

  useEffect(() => {
    // Petite pause pour ne pas appeler l'API à chaque lettre tapée
    const timer = setTimeout(async () => {
      setLoading(true);
      setError('');
      try {
        const { data } = await api.get('/products', {
          params: { search: search || undefined, category: category || undefined, page },
        });
        setProducts(data.items);
        setPages(data.pages);
      } catch (err) {
        setError(errorMessage(err));
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [search, category, page]);

  return (
    <div>
      <h1>Produits agricoles</h1>

      <div className="filters">
        <input
          placeholder="Rechercher (tomates, riz...)"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
        />
        <select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }}>
          <option value="">Toutes les catégories</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </div>

      {error && <p className="error">{error}</p>}
      {loading && <p>Chargement...</p>}
      {!loading && !error && products.length === 0 && <p>Aucun produit trouvé.</p>}

      <div className="grid">
        {products.map((p) => (
          <div className="card product" key={p.id}>
            <Link to={`/product/${p.id}`}>
                {p.image_url
                    ? <img src={imageUrl(p.image_url)} alt={p.name} />
                    : <div className="no-image">🌱</div>}
                <h3>{p.name}</h3>
            </Link>
            <p className="price">{Number(p.price).toLocaleString('fr-FR')} Ar / {p.unit}</p>
            <p className="muted">{p.farmer_name} · {p.farmer_region || 'Madagascar'}</p>
            <p className="muted">Stock : {Number(p.stock)} {p.unit}</p>
      </div>
        ))}
      </div>

      {pages > 1 && (
        <div className="pagination">
          <button disabled={page <= 1} onClick={() => setPage(page - 1)}>Précédent</button>
          <span>Page {page} / {pages}</span>
          <button disabled={page >= pages} onClick={() => setPage(page + 1)}>Suivant</button>
        </div>
      )}
    </div>
  );
}