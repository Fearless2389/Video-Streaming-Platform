import React, { useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from '../auth/AuthContext.jsx';

export default function SubscribeButton({ channelId, isSubscribed, subscriberCount, onChange }) {
  const { user } = useAuth();
  const [subbed, setSubbed] = useState(!!isSubscribed);
  const [count, setCount] = useState(subscriberCount || 0);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    if (!user) return;
    setBusy(true);
    try {
      if (!subbed) {
        const { data } = await api.post(`/users/${channelId}/subscribe`);
        setSubbed(true);
        setCount(data.subscriberCount);
        onChange?.({ subscribed: true, subscriberCount: data.subscriberCount });
      } else {
        const { data } = await api.delete(`/users/${channelId}/subscribe`);
        setSubbed(false);
        setCount(data.subscriberCount);
        onChange?.({ subscribed: false, subscriberCount: data.subscriberCount });
      }
    } finally {
      setBusy(false);
    }
  }

  const label = !user ? 'Sign in to subscribe' : subbed ? 'Subscribed' : 'Subscribe';

  return (
    <button
      onClick={toggle}
      disabled={busy || !user}
      className={
        'px-4 h-9 rounded-full text-sm font-medium ' +
        (subbed
          ? 'bg-surface2 hover:bg-border text-white'
          : 'bg-white text-black hover:bg-white/90 disabled:opacity-50')
      }
    >
      {label} · {count}
    </button>
  );
}
