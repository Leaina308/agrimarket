import { Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import ProductDetail from './pages/ProductDetail';
import Cart from './pages/Cart';
import Orders from './pages/Orders';
import Pay from './pages/Pay';
import FarmerDashboard from './pages/FarmerDashboard';
import FarmerOrders from './pages/FarmerOrders';
import Messages from './pages/Messages';
import './App.css';

export default function App() {
  return (
    <>
      <Navbar />
      <main className="container">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/product/:id" element={<ProductDetail />} />

          <Route path="/cart" element={<ProtectedRoute roles={['buyer']}><Cart /></ProtectedRoute>} />
          <Route path="/orders" element={<ProtectedRoute roles={['buyer']}><Orders /></ProtectedRoute>} />
          <Route path="/pay/:orderId" element={<ProtectedRoute roles={['buyer']}><Pay /></ProtectedRoute>} />

          <Route path="/farmer" element={<ProtectedRoute roles={['farmer']}><FarmerDashboard /></ProtectedRoute>} />
          <Route path="/farmer/orders" element={<ProtectedRoute roles={['farmer']}><FarmerOrders /></ProtectedRoute>} />

          <Route path="/messages" element={<ProtectedRoute><Messages /></ProtectedRoute>} />

          <Route path="*" element={<h2>Page introuvable</h2>} />
        </Routes>
      </main>
    </>
  );
}
