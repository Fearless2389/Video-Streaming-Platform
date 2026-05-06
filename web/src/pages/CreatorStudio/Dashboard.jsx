import React, { useEffect, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { api } from '../../api/client.js';

function Card({ label, value, hint }) {
  return (
    <div className="bg-surface rounded-xl border border-border p-4">
      <div className="text-xs text-muted">{label}</div>
      <div className="text-2xl font-semibold mt-1">{value}</div>
      {hint ? <div className="text-xs text-muted mt-1">{hint}</div> : null}
    </div>
  );
}

function fmt(n) {
  if (n == null) return '—';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function fmtMinutes(seconds) {
  if (!seconds) return '0';
  const m = Math.round(seconds / 60);
  if (m >= 1000) return `${(m / 1000).toFixed(1)}K min`;
  return `${m} min`;
}

export default function Dashboard() {
  const [overview, setOverview] = useState(null);
  const [views, setViews] = useState([]);

  useEffect(() => {
    api.get('/creator/analytics/overview').then(({ data }) => setOverview(data));
    api.get('/creator/analytics/views', { params: { granularity: 'day' } }).then(({ data }) => setViews(data.items));
  }, []);

  if (!overview) return <div className="text-muted">Loading…</div>;

  return (
    <div>
      <h1 className="text-xl font-semibold mb-4">Channel dashboard</h1>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <Card label="Subscribers" value={fmt(overview.subscribers)} hint={`+${overview.last7d.newSubscribers} this week`} />
        <Card label="Total views" value={fmt(overview.totalViews)} hint={`${fmt(overview.last7d.views)} last 7 days`} />
        <Card label="Watch time" value={fmtMinutes(overview.totalWatchTime)} />
        <Card label="Videos" value={`${overview.readyVideos} / ${overview.videos}`} hint="ready / total" />
      </div>

      <div className="bg-surface rounded-xl border border-border p-4">
        <h3 className="text-sm font-semibold mb-2">Views (last 30 days)</h3>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={views}>
              <CartesianGrid stroke="#3f3f3f" strokeDasharray="3 3" />
              <XAxis dataKey="date" stroke="#aaa" fontSize={11} />
              <YAxis stroke="#aaa" fontSize={11} />
              <Tooltip contentStyle={{ background: '#1f1f1f', border: '1px solid #3f3f3f' }} />
              <Line type="monotone" dataKey="views" stroke="#ff0033" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
