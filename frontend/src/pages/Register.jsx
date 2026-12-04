import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { errorMessage } from '../api/axios';

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    role: 'buyer', full_name: '', phone: '', password: '', region: '', address: '', farm_name: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const user = await register(form);
      navigate(user.role === 'farmer' ? '/farmer' : '/');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="card form-card">
      <h2>Inscription</h2>
      {error && <p className="error">{error}</p>}
      <form onSubmit={handleSubmit}>
        <label>Je suis</label>
        <select name="role" value={form.role} onChange={change}>
          <option value="buyer">Acheteur</option>
          <option value="farmer">Agriculteur</option>
        </select>

        <label>Nom complet</label>
        <input name="full_name" value={form.full_name} onChange={change} required />

        <label>Téléphone</label>
        <input name="phone" value={form.phone} onChange={change} placeholder="0341234567" required />

        <label>Mot de passe (6 caractères min)</label>
        <input name="password" type="password" value={form.password} onChange={change} required />

        <label>Région</label>
        <input name="region" value={form.region} onChange={change} placeholder="Analamanga" />

        <label>Adresse</label>
        <input name="address" value={form.address} onChange={change} />

        {form.role === 'farmer' && (
          <>
            <label>Nom de la ferme</label>
            <input name="farm_name" value={form.farm_name} onChange={change} />
          </>
        )}

        <button type="submit" disabled={loading}>{loading ? 'Création...' : 'Créer mon compte'}</button>
      </form>
      <p>Déjà inscrit ? <Link to="/login">Connexion</Link></p>
    </div>
  );
}
