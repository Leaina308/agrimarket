import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api, { errorMessage } from '../api/axios';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';

export default function Messages() {
  const { user } = useAuth();
  const socket = useSocket();
  const [params] = useSearchParams();
  const [conversations, setConversations] = useState([]);
  const [active, setActive] = useState(null); // { id, name }
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const bottomRef = useRef(null);
  const productId = params.get('product');

  const loadConversations = useCallback(
    () =>
      api.get('/messages/conversations')
        .then((r) => setConversations(r.data))
        .catch((err) => setError(errorMessage(err))),
    []
  );

  useEffect(() => { loadConversations(); }, [loadConversations]);

  // Ouverture depuis « Écrire au vendeur » : /messages?to=ID&product=ID
  useEffect(() => {
    const to = Number(params.get('to'));
    if (!to) return;
    setActive({ id: to, name: `Vendeur n°${to}` });
    const product = params.get('product');
    if (product) {
      api.get(`/products/${product}`)
        .then((r) => {
          const name = r.data.farm_name || r.data.farmer_name;
          setActive((a) => (a && a.id === to ? { id: to, name } : a));
        })
        .catch(() => {});
    }
  }, [params]);

  // Historique de la conversation ouverte (le serveur marque les messages comme lus)
  useEffect(() => {
    if (!active) return;
    setMessages([]);
    setError('');
    api.get(`/messages/with/${active.id}`)
      .then((r) => {
        setMessages(r.data);
        window.dispatchEvent(new Event('messages:read'));
        loadConversations();
      })
      .catch((err) => setError(errorMessage(err)));
  }, [active?.id, loadConversations]);

  // Messages en temps réel
  useEffect(() => {
    if (!socket) return;
    const onNew = (m) => {
      const other = m.sender_id === user.id ? m.receiver_id : m.sender_id;
      if (active && other === active.id) {
        setMessages((prev) => (prev.some((x) => x.id === m.id) ? prev : [...prev, m]));
        if (m.sender_id !== user.id) {
          // Message reçu dans la conversation ouverte : on le marque comme lu
          api.get(`/messages/with/${active.id}?limit=1`)
            .then(() => { window.dispatchEvent(new Event('messages:read')); loadConversations(); })
            .catch(() => {});
          return;
        }
      }
      loadConversations();
    };
    socket.on('message:new', onNew);
    return () => { socket.off('message:new', onNew); };
  }, [socket, active, user.id, loadConversations]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const send = (e) => {
    e.preventDefault();
    const content = text.trim();
    if (!content || !active) return;
    setError('');
    setSending(true);

    const payload = {
      receiver_id: active.id,
      content,
      product_id: productId && messages.length === 0 ? Number(productId) : undefined,
    };

    const done = (res) => {
      setSending(false);
      if (!res.ok) return setError(res.error);
      setText('');
      setMessages((prev) => (prev.some((x) => x.id === res.message.id) ? prev : [...prev, res.message]));
      loadConversations();
    };

    if (socket?.connected) {
      socket.emit('message:send', payload, done);
    } else {
      // Secours si le socket est coupé
      api.post('/messages', payload)
        .then((r) => done({ ok: true, message: r.data }))
        .catch((err) => done({ ok: false, error: errorMessage(err) }));
    }
  };

  return (
    <div>
      <h1>Messagerie</h1>
      <div className="chat">
        <aside className="card chat-list">
          {conversations.length === 0 && <p className="muted">Aucune conversation.</p>}
          {conversations.map((c) => (
            <button
              key={c.user_id}
              className={`conv ${active?.id === c.user_id ? 'on' : ''}`}
              onClick={() => setActive({ id: c.user_id, name: c.full_name })}
            >
              <span className="conv-name">
                {c.full_name}
                {Number(c.unread) > 0 && <span className="pill">{c.unread}</span>}
              </span>
              <span className="conv-last">{c.last_message}</span>
            </button>
          ))}
        </aside>

        <section className="card chat-box">
          {!active ? (
            <p className="muted">Sélectionnez une conversation, ou écrivez à un vendeur depuis la page d'un produit.</p>
          ) : (
            <>
              <h3>{active.name}</h3>
              <div className="chat-messages">
                {messages.length === 0 && <p className="muted">Aucun message. Écrivez le premier !</p>}
                {messages.map((m) => (
                  <div key={m.id} className={`bubble ${m.sender_id === user.id ? 'mine' : 'theirs'}`}>
                    {m.content}
                    <small>{new Date(m.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</small>
                  </div>
                ))}
                <div ref={bottomRef} />
              </div>
              {error && <p className="error">{error}</p>}
              <form className="chat-form" onSubmit={send}>
                <input
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder="Votre message..."
                  maxLength={2000}
                />
                <button type="submit" disabled={sending || !text.trim()}>Envoyer</button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
