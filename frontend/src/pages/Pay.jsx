import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { errorMessage } from '../api/axios';

const PROVIDERS = [
  { id: 'mvola', label: 'MVola (034 / 038)' },
  { id: 'orange_money', label: 'Orange Money (032 / 037)' },
  { id: 'airtel_money', label: 'Airtel Money (033)' },
];

export default function Pay() {
  const { orderId } = useParams();
  const navigate = useNavigate();
  const [order, setOrder] = useState(null);
  const [provider, setProvider] = useState('mvola');
  const [phone, setPhone] = useState('');
  const [payment, setPayment] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get(`/orders/${orderId}`)
      .then((r) => setOrder(r.data))
      .catch((err) => setError(errorMessage(err)));
  }, [orderId]);

  const startPayment = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { data } = await api.post('/payments', { order_id: Number(orderId), provider, phone });
      setPayment(data);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  // Simulation : remplace la validation sur le téléphone
  const simulate = async (result) => {
    setError('');
    setLoading(true);
    try {
      await api.post(`/payments/${payment.id}/simulate`, { result });
      if (result === 'success') navigate('/orders');
      else { setPayment(null); setError('Paiement échoué. Vous pouvez réessayer.'); }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  if (!order) return error ? <p className="error">{error}</p> : <p>Chargement...</p>;
  if (order.status !== 'pending' && !payment) {
    return <p>Cette commande n'est plus à payer. <Link to="/orders">Mes commandes</Link></p>;
  }

  return (
    <div className="card form-card">
      <h2>Paiement de la commande n°{order.id}</h2>
      <h3>{Number(order.total).toLocaleString('fr-FR')} Ar</h3>
      {error && <p className="error">{error}</p>}

      {!payment ? (
        <form onSubmit={startPayment}>
          <label>Opérateur</label>
          <select value={provider} onChange={(e) => setProvider(e.target.value)}>
            {PROVIDERS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>

          <label>Numéro Mobile Money</label>
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0341234567" required />

          <button type="submit" disabled={loading}>{loading ? 'Envoi...' : 'Payer'}</button>
        </form>
      ) : (
        <div>
          <p>{payment.message}</p>
          {payment.mode === 'simulation' && (
            <>
              <p className="muted">Mode simulation : choisissez le résultat.</p>
              <div className="row">
                <button onClick={() => simulate('success')} disabled={loading}>Simuler un succès</button>
                <button className="danger" onClick={() => simulate('failed')} disabled={loading}>Simuler un échec</button>
              </div>
            </>
          )}
        </div>
      )}
      <p><Link to="/orders">Payer plus tard</Link></p>
    </div>
  );
}