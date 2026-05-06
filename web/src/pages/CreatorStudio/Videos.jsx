import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client.js';

function statusPill(status) {
  const cls =
    status === 'ready'
      ? 'bg-emerald-900/40 text-emerald-300'
      : status === 'processing' || status === 'uploading'
        ? 'bg-amber-900/40 text-amber-300'
        : status === 'failed'
          ? 'bg-red-900/40 text-red-300'
          : 'bg-surface2 text-muted';
  return <span className={`px-2 py-0.5 rounded text-xs ${cls}`}>{status}</span>;
}

function fmtDuration(s) {
  if (!s) return '—';
  const total = Math.floor(s);
  const m = Math.floor(total / 60);
  const sec = total % 60;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

export default function Videos() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  function load() {
    setLoading(true);
    api
      .get('/creator/analytics/videos')
      .then(({ data }) => setItems(data.items))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, []);

  async function remove(id) {
    if (!confirm('Delete this video and all its files?')) return;
    await api.delete(`/videos/${id}`);
    load();
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-semibold">Your videos</h1>
        <Link to="/upload" className="px-3 h-9 inline-flex items-center bg-accent rounded-full text-sm font-medium">
          Upload
        </Link>
      </div>

      <div className="bg-surface border border-border rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-surface2 text-left text-xs uppercase tracking-wide text-muted">
            <tr>
              <th className="p-3">Video</th>
              <th className="p-3">Status</th>
              <th className="p-3">Visibility</th>
              <th className="p-3 text-right">Views</th>
              <th className="p-3 text-right">Likes</th>
              <th className="p-3 text-right">Comments</th>
              <th className="p-3">Length</th>
              <th className="p-3"></th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} className="p-6 text-muted">
                  Loading…
                </td>
              </tr>
            ) : items.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-6 text-muted">
                  No videos yet. <Link to="/upload" className="underline">Upload one</Link>.
                </td>
              </tr>
            ) : (
              items.map((v) => (
                <tr key={v.id} className="border-t border-border hover:bg-surface2/40">
                  <td className="p-3">
                    <Link to={`/watch/${v.id}`} className="flex items-center gap-3">
                      <div className="w-24 aspect-video bg-bg rounded overflow-hidden shrink-0">
                        {v.thumbnailUrl ? <img src={v.thumbnailUrl} alt="" className="w-full h-full object-cover" /> : null}
                      </div>
                      <div className="min-w-0">
                        <div className="font-medium truncate">{v.title}</div>
                        <div className="text-xs text-muted">
                          {new Date(v.publishedAt || v.createdAt).toLocaleDateString()}
                        </div>
                      </div>
                    </Link>
                  </td>
                  <td className="p-3">{statusPill(v.status)}</td>
                  <td className="p-3 text-muted capitalize">{v.visibility}</td>
                  <td className="p-3 text-right">{v.viewCount.toLocaleString()}</td>
                  <td className="p-3 text-right">{v.likeCount.toLocaleString()}</td>
                  <td className="p-3 text-right">{v.commentCount.toLocaleString()}</td>
                  <td className="p-3 text-muted">{fmtDuration(v.duration)}</td>
                  <td className="p-3">
                    <button onClick={() => remove(v.id)} className="text-xs text-muted hover:text-accent">
                      Delete
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
