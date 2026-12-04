import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useSocket } from '../context/SocketContext';
import api from '../api/axios';

export default function Navbar() {
  const { user, logout } = useAuth();
  const { count, clear } = useCart();
  const socket = useSocket();
  const navigate = useNavigate();
  const location = useLocation();
  const [unread, setUnread] = useState(0);

  useEffect(() => {
    if (!user) { setUnread(0); return; }
    const refresh = () =>
      api.get('/messages/unread-count').then((r) => setUnread(r.data.count)).catch(() => {});
    refresh();
    window.addEventListener('messages:read', refresh);
    socket?.on('message:new', refresh);
    return () => {
      window.removeEventListener('messages:read', refresh);
      socket?.off('message:new', refresh);
    };
  }, [user, socket, location.pathname]);

  const handleLogout = () => {
    clear();
    logout();
    navigate('/');
  };

  return (
    <nav className="navbar">
      <Link to="/" className="brand">🌾 AgriMarket</Link>
      <div className="nav-links">
        <Link to="/">Produits</Link>

        {user?.role === 'buyer' && (
          <>
            <Link to="/cart">Panier{count > 0 ? ` (${count})` : ''}</Link>
            <Link to="/orders">Mes commandes</Link>
          </>
        )}
        {user?.role === 'farmer' && (
          <>
            <Link to="/farmer">Mes produits</Link>
            <Link to="/farmer/orders">Commandes reçues</Link>
          </>
        )}
        {user && (
          <Link to="/messages">
            Messages{unread > 0 && <span className="pill">{unread}</span>}
          </Link>
        )}

        {user ? (
          <>
            <span className="user-name">{user.full_name}</span>
            <button onClick={handleLogout}>Déconnexion</button>
          </>
        ) : (
          <>
            <Link to="/login">Connexion</Link>
            <Link to="/register" className="btn-link">Inscription</Link>
          </>
        )}
      </div>
    </nav>
  );
}
