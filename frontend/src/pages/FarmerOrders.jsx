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

function DeliveryForm({ orderId, onCreate }) {
  const [f, setF] = useState({ carrier_name: '', carrier_phone: '', estimated_date: '' });
  const change = (e) => setF({ ...f, [e.target.name]: e.target.value });

  return (
    <form onSubmit={(e) => { e.preventDefault(); onCreate({ order_id: orderId, ...f }); }}>
      <label>Transporteur</label>
      <input name="carrier_name" value={f.carrier_name} onChange={change} placeholder="Taxi-brousse Rakoto" />
      <label>Téléphone du transporteur</label>
      <input name="carrier_phone" value={f.carrier_phone} onChange={change} placeholder="0331112233" />
      <label>Date estimée</label>
      <input name="estimated_date" type="date" value={f.estimated_date} onChange={change} />
      <button type="submit">Organiser la livraison</button>
    </form>
  );
}

export default function FarmerOrders() {
  const [orders, setOrders] = useState([]);
  const [deliveries, setDeliveries] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      const [rec, del] = await Promise.all([api.get('/orders/received'), api.get('/deliveries/mine')]);

      // /received renvoie une ligne par produit : on regroupe par commande
      const map = {};
      rec.data.forEach((r) => {
        if (!map[r.order_id]) {
          map[r.order_id] = {
            id: r.order_id, status: r.status, address: r.delivery_address,
            created_at: r.created_at, buyer_name: r.buyer_name, buyer_phone: r.buyer_phone, lines: [],
          };
        }
        map[r.order_id].lines.push(r);
      });
      setOrders(Object.values(map).sort((a, b) => b.id - a.id));

      const byOrder = {};
      del.data.forEach((d) => { byOrder[d.order_id] = d; });
      setDeliveries(byOrder);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const run = async (fn) => {
    setError('');
    try {
      await fn();
      await load();
    } catch (err) {
      setError(errorMessage(err));
    }
  };

  const setOrderStatus = (id, status) => run(() => api.patch(`/orders/${id}/status`, { status }));
  const createDelivery = (body) => run(() => api.post('/deliveries', body));
  const setDeliveryStatus = (id, status) => run(() => api.patch(`/deliveries/${id}`, { status }));

  const cancel = (id) => {
    if (!window.confirm('Annuler cette commande ? Le stock sera remis. Si elle est payée, le remboursement doit être fait manuellement.')) return;
    setOrderStatus(id, 'cancelled');
  };

  if (loading) return <p>Chargement...</p>;

  return (
    <div>
      <div className="row between">
        <h1>Commandes reçues</h1>
        <Link to="/farmer" className="btn-link solid">Mes produits</Link>
      </div>
      {error && <p className="error">{error}</p>}
      {orders.length === 0 && <p>Aucune commande reçue pour l'instant.</p>}

      {orders.map((o) => {
        const d = deliveries[o.id];
        const closed = ['delivered', 'cancelled'].includes(o.status);
        const total = o.lines.reduce((s, l) => s + Number(l.unit_price) * Number(l.quantity), 0);

        return (
          <div className="card order" key={o.id}>
            <div className="row between">
              <strong>Commande n°{o.id}</strong>
              <span className={`badge ${o.status}`}>{STATUS[o.status]}</span>
            </div>
            <p className="muted">
              {new Date(o.created_at).toLocaleDateString('fr-FR')} · Acheteur : {o.buyer_name} ({o.buyer_phone})
            </p>
            <p className="muted">📍 {o.address}</p>

            <ul>
              {o.lines.map((l, idx) => (
                <li key={idx}>
                  {Number(l.quantity)} {l.unit} de {l.product_name} · {Number(l.unit_price).toLocaleString('fr-FR')} Ar
                </li>
              ))}
            </ul>
            <strong>Total de vos produits : {total.toLocaleString('fr-FR')} Ar</strong>

            {o.status === 'pending' && <p className="muted">En attente du paiement de l'acheteur.</p>}

            <div className="row">
              {o.status === 'paid' && (
                <button onClick={() => setOrderStatus(o.id, 'confirmed')}>Confirmer la commande</button>
              )}
              {!closed && o.status !== 'pending' && (
                <button className="danger" onClick={() => cancel(o.id)}>Annuler</button>
              )}
            </div>

            {['paid', 'confirmed', 'shipped', 'delivered'].includes(o.status) && (
              <div className="delivery-box">
                <h4>🚚 Livraison</h4>

                {!d && ['paid', 'confirmed'].includes(o.status) && (
                  <DeliveryForm orderId={o.id} onCreate={createDelivery} />
                )}
                {!d && !['paid', 'confirmed'].includes(o.status) && <p className="muted">Aucune livraison.</p>}

                {d && (
                  <>
                    <p>
                      <strong>{DELIVERY[d.status]}</strong>
                      {d.carrier_name && ` · ${d.carrier_name}`}
                      {d.carrier_phone && ` (${d.carrier_phone})`}
                      {d.estimated_date && ` · prévue le ${new Date(d.estimated_date).toLocaleDateString('fr-FR')}`}
                    </p>
                    <div className="row">
                      {['preparing', 'failed'].includes(d.status) && (
                        <button onClick={() => setDeliveryStatus(d.id, 'in_transit')}>Marquer « en route »</button>
                      )}
                      {d.status === 'in_transit' && (
                        <>
                          <button onClick={() => setDeliveryStatus(d.id, 'delivered')}>Marquer « livrée »</button>
                          <button className="danger" onClick={() => setDeliveryStatus(d.id, 'failed')}>Échec</button>
                        </>
                      )}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
