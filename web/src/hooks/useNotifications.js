import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import { getAccessToken } from '../api/client.js';
import { useAuth } from '../auth/AuthContext.jsx';

let _socket = null;

function getNotifSocket(token) {
  if (_socket && _socket.auth?.token === token) return _socket;
  if (_socket) _socket.disconnect();
  _socket = io('/notifications', {
    transports: ['websocket'],
    auth: { token },
  });
  return _socket;
}

export default function useNotifications() {
  const { user } = useAuth();
  const [items, setItems] = useState([]); // { kind, payload, ts, read }
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (!user) {
      setItems([]);
      return undefined;
    }
    const tok = getAccessToken();
    if (!tok) return undefined;

    const socket = getNotifSocket(tok);
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onNewVideo = (payload) =>
      setItems((cur) => [{ kind: 'new-video', payload, ts: Date.now(), read: false }, ...cur].slice(0, 50));
    const onNewComment = (payload) =>
      setItems((cur) => [{ kind: 'new-comment', payload, ts: Date.now(), read: false }, ...cur].slice(0, 50));

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('new-video', onNewVideo);
    socket.on('new-comment', onNewComment);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('new-video', onNewVideo);
      socket.off('new-comment', onNewComment);
    };
  }, [user]);

  function markAllRead() {
    setItems((cur) => cur.map((n) => ({ ...n, read: true })));
  }

  const unread = items.filter((i) => !i.read).length;
  return { items, unread, connected, markAllRead };
}
