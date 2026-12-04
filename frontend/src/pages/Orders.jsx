import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errorMessage } from '../api/axios';

const STATUS = {
  pending: 'En attente de paiement', paid: 'Payée', confirmed: 'Confirmée',
  shipped: 'Expédiée', delivered: 'Livrée', cancelled: 'Annulée',
};
const DELIVERY = {
  preparing: 'En préparation', in_transit: 'En route', delivered: 'Livrée', failed: 'Échec de livraison',
};

export default function Orders() {
  const [orders, setOrders] = useState([]);
  const [deliveries, setDeliveries] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const { data } = await api.get('/orders/mine');
      setOrders(data);

      // Suivi de livraison pour les commandes concernées (404 = pas encore de livraison)
      const found = {};
      await Promise.all(
        data
          .filter((o) => ['confirmed', 'paid', 'shipped', 'delivered'].includes(o.status))
          .map((o) =>
            api.get(`/deliveries/order/${o.id}`)
              .then((r) => { found[o.id] = r.data; })
              .catch(() => {})
          )
      );
      setDeliveries(found);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const cancel = async (id) => {
    if (!window.confirm('Annuler cette commande ?')) return;
    try {
      await api.patch(`/orders/${id}/cancel`);
      load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  if (loading) return <p>Chargement...</p>;

  return (
    <div>
      <h1>Mes commandes</h1>
      {error && <p className="error">{error}</p>}
      {orders.length === 0 && <p>Aucune commande. <Link to="/">Voir les produits</Link></p>}

      {orders.map((o) => {
        const d = deliveries[o.id];
        return (
          <div className="card order" key={o.id}>
            <div className="row between">
              <strong>Commande n°{o.id}</strong>
              <span className={`badge ${o.status}`}>{STATUS[o.status]}</span>
            </div>
            <p className="muted">
              {new Date(o.created_at).toLocaleDateString('fr-FR')} · {o.delivery_address}
            </p>

            <ul>
              {o.items.map((i) => (
                <li key={i.id}>{Number(i.quantity)} {i.unit} de {i.name} · {Number(i.unit_price).toLocaleString('fr-FR')} Ar</li>
              ))}
            </ul>
            <strong>Total : {Number(o.total).toLocaleString('fr-FR')} Ar</strong>

            {d && (
              <p className="muted">
                🚚 Livraison : {DELIVERY[d.status]}
                {d.carrier_name && ` · ${d.carrier_name}`}
                {d.carrier_phone && ` (${d.carrier_phone})`}
                {d.estimated_date && ` · prévue le ${new Date(d.estimated_date).toLocaleDateString('fr-FR')}`}
              </p>
            )}

            {o.status === 'pending' && (
              <div className="row">
                <Link to={`/pay/${o.id}`} className="btn-link solid">Payer</Link>
                <button className="danger" onClick={() => cancel(o.id)}>Annuler</button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}