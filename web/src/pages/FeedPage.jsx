import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api/client.js';
import VideoCard from '../components/VideoCard.jsx';
import { GridSkeleton } from '../components/Skeleton.jsx';
import { useAuth } from '../auth/AuthContext.jsx';

const PUBLIC_FILTERS = [
  { key: 'recent', label: 'Recent' },
  { key: 'trending', label: 'Trending' },
  { key: 'views', label: 'Most viewed' },
];
const AUTH_FILTERS = [
  { key: 'foryou', label: 'For you' },
  { key: 'subscriptions', label: 'Subscriptions' },
];

export default function FeedPage() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState(user ? 'foryou' : 'recent');
  const sentinelRef = useRef(null);

  const filters = useMemo(() => (user ? [...AUTH_FILTERS, ...PUBLIC_FILTERS] : PUBLIC_FILTERS), [user]);

  const load = useCallback(
    async (reset = false) => {
      setLoading(true);
      try {
        const { data } = await api.get('/videos/feed', {
          params: { sort, cursor: reset ? undefined : cursor, limit: 20 },
        });
        setItems((prev) => (reset ? data.items : [...prev, ...data.items]));
        setCursor(data.nextCursor);
        setHasMore(Boolean(data.nextCursor));
      } finally {
        setLoading(false);
      }
    },
    [cursor, sort],
  );

  useEffect(() => {
    setItems([]);
    setCursor(null);
    setHasMore(true);
    load(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sort]);

  useEffect(() => {
    if (!sentinelRef.current || !hasMore || loading) return undefined;
    const obs = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting) load(false);
    });
    obs.observe(sentinelRef.current);
    return () => obs.disconnect();
  }, [load, hasMore, loading]);

  return (
    <div className="px-4 py-6 max-w-7xl mx-auto">
      <div className="flex items-center gap-2 mb-4 flex-wrap">
        {filters.map((f) => (
          <button
            key={f.key}
            onClick={() => setSort(f.key)}
            className={
              'px-3 h-8 rounded-full text-sm ' +
              (sort === f.key ? 'bg-white text-bg' : 'bg-surface border border-border text-muted hover:text-white')
            }
          >
            {f.label}
          </button>
        ))}
      </div>

      {items.length === 0 && loading ? (
        <GridSkeleton />
      ) : items.length === 0 ? (
        <div className="text-muted py-16 text-center">No videos to show.</div>
      ) : (
        <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((v) => (
            <VideoCard key={v.id} video={v} />
          ))}
        </div>
      )}

      <div ref={sentinelRef} className="h-12 mt-8 flex items-center justify-center text-muted text-sm">
        {loading ? 'Loading…' : hasMore ? 'Scroll for more' : 'You reached the end'}
      </div>
    </div>
  );
}
