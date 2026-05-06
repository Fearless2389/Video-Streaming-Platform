import React, { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from '../auth/AuthContext.jsx';

export default function LikeButtons({ videoId, initialLikes = 0, initialDislikes = 0 }) {
  const { user } = useAuth();
  const [likes, setLikes] = useState(initialLikes);
  const [dislikes, setDislikes] = useState(initialDislikes);
  const [vote, setVote] = useState(0); // 1, -1, or 0
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLikes(initialLikes);
    setDislikes(initialDislikes);
  }, [initialLikes, initialDislikes]);

  useEffect(() => {
    if (!user) return;
    api
      .get(`/videos/${videoId}/my-vote`)
      .then(({ data }) => setVote(data.value || 0))
      .catch(() => {});
  }, [user, videoId]);

  async function send(value) {
    if (!user) return;
    setBusy(true);
    const path = value === 1 ? 'like' : 'dislike';
    try {
      const { data } = await api.post(`/videos/${videoId}/${path}`);
      setLikes(data.likeCount);
      setDislikes(data.dislikeCount);
      setVote((v) => (v === value ? 0 : value));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="inline-flex bg-surface rounded-full overflow-hidden border border-border text-sm">
      <button
        disabled={busy || !user}
        onClick={() => send(1)}
        className={'px-4 h-9 inline-flex items-center gap-2 hover:bg-surface2 ' + (vote === 1 ? 'text-accent' : '')}
        title={user ? 'Like' : 'Sign in to like'}
      >
        👍 <span>{likes}</span>
      </button>
      <div className="w-px bg-border" />
      <button
        disabled={busy || !user}
        onClick={() => send(-1)}
        className={'px-4 h-9 inline-flex items-center gap-2 hover:bg-surface2 ' + (vote === -1 ? 'text-accent' : '')}
        title={user ? 'Dislike' : 'Sign in to dislike'}
      >
        👎 <span>{dislikes}</span>
      </button>
    </div>
  );
}
