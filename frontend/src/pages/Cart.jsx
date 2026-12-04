import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api, { imageUrl, errorMessage } from '../api/axios';
import { useCart } from '../context/CartContext';

export default function Cart() {
  const { items, setQuantity, remove, clear, total } = useCart();
  const navigate = useNavigate();
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleOrder = async () => {
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/orders', {
        delivery_address: address,
        items: items.map((i) => ({ product_id: i.id, quantity: i.quantity })),
      });
      clear();
      navigate(`/pay/${data.id}`);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  if (items.length === 0) {
    return (
      <div>
        <h1>Mon panier</h1>
        <p>Votre panier est vide. <Link to="/">Voir les produits</Link></p>
      </div>
    );
  }

  return (
    <div>
      <h1>Mon panier</h1>

      {items.map((i) => (
        <div className="card cart-row" key={i.id}>
          {i.image_url ? <img src={imageUrl(i.image_url)} alt={i.name} /> : <div className="thumb">🌱</div>}
          <div className="grow">
            <strong>{i.name}</strong>
            <p className="muted">{i.farmer_name} · {i.price.toLocaleString('fr-FR')} Ar / {i.unit}</p>
          </div>
          <input
            type="number" min="1" max={i.stock} value={i.quantity}
            onChange={(e) => setQuantity(i.id, Number(e.target.value) || 1)}
          />
          <strong>{(i.price * i.quantity).toLocaleString('fr-FR')} Ar</strong>
          <button className="danger" onClick={() => remove(i.id)}>✕</button>
        </div>
      ))}

      <div className="card">
        <h3>Total : {total.toLocaleString('fr-FR')} Ar</h3>
        <label>Adresse de livraison</label>
        <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Lot, quartier, ville" />
        {error && <p className="error">{error}</p>}
        <button onClick={handleOrder} disabled={loading || !address.trim()}>
          {loading ? 'Envoi...' : 'Valider la commande'}
        </button>
      </div>
    </div>
  );
}