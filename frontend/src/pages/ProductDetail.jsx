import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { imageUrl, errorMessage } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';

export default function ProductDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const { add } = useCart();
  const navigate = useNavigate();
  const [product, setProduct] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState('');
  const [added, setAdded] = useState(false);

  useEffect(() => {
    api.get(`/products/${id}`)
      .then((r) => setProduct(r.data))
      .catch((err) => setError(errorMessage(err)));
  }, [id]);

  if (error) return <p className="error">{error}</p>;
  if (!product) return <p>Chargement...</p>;

  const stock = Number(product.stock);
  const isBuyer = user?.role === 'buyer';

  const handleAdd = () => {
    add(product, Number(quantity));
    setAdded(true);
    setTimeout(() => setAdded(false), 2000);
  };

  return (
    <div className="card detail">
      {product.image_url
        ? <img src={imageUrl(product.image_url)} alt={product.name} />
        : <div className="no-image">🌱</div>}

      <div>
        <h1>{product.name}</h1>
        <p className="price">{Number(product.price).toLocaleString('fr-FR')} Ar / {product.unit}</p>
        <p>{product.description || 'Aucune description.'}</p>
        <p className="muted">Catégorie : {product.category_name || '—'}</p>
        <p className="muted">
          Vendeur : {product.farm_name || product.farmer_name} · {product.farmer_region || 'Madagascar'}
          {product.verified ? ' ✅' : ''}
        </p>
        <p className="muted">Stock : {stock} {product.unit}</p>

        {isBuyer && stock > 0 && (
          <div className="row">
            <input
              type="number" min="1" max={stock} value={quantity}
              onChange={(e) => setQuantity(Math.max(1, Math.min(Number(e.target.value) || 1, stock)))}
            />
            <button onClick={handleAdd}>Ajouter au panier</button>
          </div>
        )}
        {added && <p className="success">Ajouté au panier ✔ <Link to="/cart">Voir le panier</Link></p>}
        {stock <= 0 && <p className="error">Rupture de stock</p>}

        {!user && <p><Link to="/login">Connectez-vous</Link> pour commander.</p>}
        {isBuyer && (
          <button className="secondary" onClick={() => navigate(`/messages?to=${product.farmer_id}&product=${product.id}`)}>
            Écrire au vendeur
          </button>
        )}
      </div>
    </div>
  );
}
