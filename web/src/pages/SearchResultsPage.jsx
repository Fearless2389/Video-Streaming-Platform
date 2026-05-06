import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api/client.js';
import VideoCard from '../components/VideoCard.jsx';
import { GridSkeleton } from '../components/Skeleton.jsx';

const SORTS = [
  { key: 'relevance', label: 'Relevance' },
  { key: 'recent', label: 'Recent' },
  { key: 'views', label: 'Most viewed' },
];

export default function SearchResultsPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const sort = params.get('sort') || 'relevance';
  const category = params.get('category') || '';
  const [items, setItems] = useState(null);

  useEffect(() => {
    if (!q) {
      setItems([]);
      return;
    }
    setItems(null);
    api
      .get('/videos/search', { params: { q, sort, category: category || undefined } })
      .then(({ data }) => setItems(data.items))
      .catch(() => setItems([]));
  }, [q, sort, category]);

  function update(field, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(field, value);
    else next.delete(field);
    setParams(next);
  }

  return (
    <div className="px-4 py-6 max-w-7xl mx-auto grid gap-6 lg:grid-cols-[220px_1fr]">
      <aside>
        <h3 className="text-sm font-semibold mb-3">Filters</h3>

        <div className="mb-4">
          <div className="text-xs text-muted mb-1">Sort by</div>
          <div className="flex flex-col gap-1">
            {SORTS.map((s) => (
              <button
                key={s.key}
                onClick={() => update('sort', s.key === 'relevance' ? '' : s.key)}
                className={
                  'px-3 h-8 rounded text-sm text-left ' +
                  (sort === s.key ? 'bg-surface text-white' : 'text-muted hover:text-white hover:bg-surface')
                }
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block">
            <span className="text-xs text-muted">Category</span>
            <input
              defaultValue={category}
              onBlur={(e) => update('category', e.target.value)}
              placeholder="any"
              className="mt-1 w-full h-9 px-3 bg-bg border border-border rounded text-sm"
            />
          </label>
        </div>
      </aside>

      <section>
        <h1 className="text-xl font-semibold mb-4">
          {q ? <>Results for &ldquo;<span className="text-accent">{q}</span>&rdquo;</> : 'Search'}
        </h1>
        {items === null ? (
          <GridSkeleton />
        ) : items.length === 0 ? (
          <div className="text-muted">No videos match.</div>
        ) : (
          <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((v) => (
              <VideoCard key={v.id} video={v} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
