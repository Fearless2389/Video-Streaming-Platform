import { useEffect, useState } from 'react';
import { io } from 'socket.io-client';

let _viewsSocket = null;

function getViewsSocket() {
  if (!_viewsSocket) {
    _viewsSocket = io('/views', { transports: ['websocket'], autoConnect: true });
  }
  return _viewsSocket;
}

export default function useLiveViewers(videoId) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!videoId) return undefined;
    const socket = getViewsSocket();

    function onViewers(payload) {
      if (payload?.videoId === videoId) setCount(payload.count || 0);
    }
    socket.on('viewers', onViewers);

    const start = () => socket.emit('watch:start', videoId);
    if (socket.connected) start();
    socket.once('connect', start);

    return () => {
      socket.emit('watch:stop', videoId);
      socket.off('viewers', onViewers);
    };
  }, [videoId]);

  return count;
}
