import { createContext, useContext, useEffect, useState } from 'react';

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const [items, setItems] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('cart')) || [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem('cart', JSON.stringify(items));
  }, [items]);

  // product : { id, name, price, unit, stock, image_url, farmer_name }
  const add = (product, quantity) => {
    setItems((prev) => {
      const found = prev.find((i) => i.id === product.id);
      const max = Number(product.stock);
      if (found) {
        const qty = Math.min(found.quantity + quantity, max);
        return prev.map((i) => (i.id === product.id ? { ...i, quantity: qty, stock: max } : i));
      }
      return [...prev, {
        id: product.id, name: product.name, price: Number(product.price), unit: product.unit,
        stock: max, image_url: product.image_url, farmer_name: product.farmer_name,
        quantity: Math.min(quantity, max),
      }];
    });
  };

  const setQuantity = (id, quantity) =>
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, quantity: Math.max(1, Math.min(quantity, i.stock)) } : i))
    );

  const remove = (id) => setItems((prev) => prev.filter((i) => i.id !== id));
  const clear = () => setItems([]);

  const total = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
  const count = items.length;

  return (
    <CartContext.Provider value={{ items, add, setQuantity, remove, clear, total, count }}>
      {children}
    </CartContext.Provider>
  );
}

export const useCart = () => useContext(CartContext);