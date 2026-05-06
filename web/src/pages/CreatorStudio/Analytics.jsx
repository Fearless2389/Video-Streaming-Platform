import React, { useEffect, useMemo, useState } from 'react';
import {
  AreaChart,
  Area,
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { api } from '../../api/client.js';

const GRANULARITIES = [
  { key: 'day', label: 'Day' },
  { key: 'week', label: 'Week' },
  { key: 'month', label: 'Month' },
];

const PIE_COLORS = ['#ff0033', '#ff6b6b', '#4dabf7', '#ffd43b', '#94d82d', '#a78bfa', '#74c0fc', '#ff922b'];

function ChartCard({ title, children, controls }) {
  return (
    <div className="bg-surface rounded-xl border border-border p-4 mb-4">
      <div className="flex items-center justify-between mb-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        {controls}
      </div>
      <div className="h-64">{children}</div>
    </div>
  );
}

export default function Analytics() {
  const [granularity, setGranularity] = useState('day');
  const [views, setViews] = useState([]);
  const [watch, setWatch] = useState([]);
  const [subs, setSubs] = useState([]);
  const [videos, setVideos] = useState([]);
  const [retention, setRetention] = useState([]);
  const [traffic, setTraffic] = useState([]);
  const [selectedVideo, setSelectedVideo] = useState('');

  useEffect(() => {
    api.get('/creator/analytics/views', { params: { granularity } }).then(({ data }) => setViews(data.items));
    api.get('/creator/analytics/watch-time', { params: { granularity } }).then(({ data }) => setWatch(data.items));
    api.get('/creator/analytics/subscribers', { params: { granularity } }).then(({ data }) => setSubs(data.items));
  }, [granularity]);

  useEffect(() => {
    api.get('/creator/analytics/videos').then(({ data }) => {
      setVideos(data.items);
      if (!selectedVideo && data.items.length) setSelectedVideo(data.items[0].id);
    });
    api.get('/creator/analytics/traffic-sources').then(({ data }) => setTraffic(data.items));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedVideo) return;
    api
      .get(`/creator/analytics/retention/${selectedVideo}`)
      .then(({ data }) => setRetention(data.items))
      .catch(() => setRetention([]));
  }, [selectedVideo]);

  const granularityCtl = useMemo(
    () => (
      <div className="flex gap-1">
        {GRANULARITIES.map((g) => (
          <button
            key={g.key}
            onClick={() => setGranularity(g.key)}
            className={
              'px-2 h-7 rounded text-xs ' +
              (granularity === g.key ? 'bg-white text-bg' : 'bg-bg border border-border text-muted hover:text-white')
            }
          >
            {g.label}
          </button>
        ))}
      </div>
    ),
    [granularity],
  );

  return (
    <div>
      <h1 className="text-xl font-semibold mb-4">Analytics</h1>

      <ChartCard title="Views" controls={granularityCtl}>
        <ResponsiveContainer>
          <LineChart data={views}>
            <CartesianGrid stroke="#3f3f3f" strokeDasharray="3 3" />
            <XAxis dataKey="date" stroke="#aaa" fontSize={11} />
            <YAxis stroke="#aaa" fontSize={11} />
            <Tooltip contentStyle={{ background: '#1f1f1f', border: '1px solid #3f3f3f' }} />
            <Line type="monotone" dataKey="views" stroke="#ff0033" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Watch time (minutes)" controls={granularityCtl}>
        <ResponsiveContainer>
          <AreaChart data={watch}>
            <CartesianGrid stroke="#3f3f3f" strokeDasharray="3 3" />
            <XAxis dataKey="date" stroke="#aaa" fontSize={11} />
            <YAxis stroke="#aaa" fontSize={11} />
            <Tooltip contentStyle={{ background: '#1f1f1f', border: '1px solid #3f3f3f' }} />
            <Area type="monotone" dataKey="minutes" stroke="#4dabf7" fill="#4dabf755" />
          </AreaChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="New subscribers" controls={granularityCtl}>
        <ResponsiveContainer>
          <BarChart data={subs}>
            <CartesianGrid stroke="#3f3f3f" strokeDasharray="3 3" />
            <XAxis dataKey="date" stroke="#aaa" fontSize={11} />
            <YAxis stroke="#aaa" fontSize={11} />
            <Tooltip contentStyle={{ background: '#1f1f1f', border: '1px solid #3f3f3f' }} />
            <Bar dataKey="newSubscribers" fill="#94d82d" />
          </BarChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard
        title="Audience retention"
        controls={
          <select
            value={selectedVideo}
            onChange={(e) => setSelectedVideo(e.target.value)}
            className="h-7 px-2 bg-bg border border-border rounded text-xs"
          >
            {videos.map((v) => (
              <option key={v.id} value={v.id}>
                {v.title.slice(0, 50)}
              </option>
            ))}
          </select>
        }
      >
        <ResponsiveContainer>
          <AreaChart data={retention}>
            <CartesianGrid stroke="#3f3f3f" strokeDasharray="3 3" />
            <XAxis dataKey="percent" tickFormatter={(p) => `${p}%`} stroke="#aaa" fontSize={11} />
            <YAxis stroke="#aaa" fontSize={11} />
            <Tooltip contentStyle={{ background: '#1f1f1f', border: '1px solid #3f3f3f' }} />
            <Area type="monotone" dataKey="views" stroke="#ffd43b" fill="#ffd43b55" />
          </AreaChart>
        </ResponsiveContainer>
      </ChartCard>

      <ChartCard title="Traffic sources">
        <ResponsiveContainer>
          <PieChart>
            <Pie data={traffic} dataKey="value" nameKey="name" outerRadius={90} label>
              {traffic.map((_, i) => (
                <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
              ))}
            </Pie>
            <Tooltip contentStyle={{ background: '#1f1f1f', border: '1px solid #3f3f3f' }} />
            <Legend />
          </PieChart>
        </ResponsiveContainer>
      </ChartCard>
    </div>
  );
}
