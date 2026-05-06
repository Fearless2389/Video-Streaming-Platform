import React from 'react';
import { Link } from 'react-router-dom';

function formatDuration(s) {
  if (!s || !Number.isFinite(s)) return '';
  const total = Math.floor(s);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  if (h) return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  return `${m}:${String(sec).padStart(2, '0')}`;
}

function formatCount(n) {
  if (!n) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

function timeAgo(d) {
  const date = typeof d === 'string' ? new Date(d) : d;
  const sec = Math.max(0, (Date.now() - date.getTime()) / 1000);
  const ranges = [
    [60, 'second'],
    [60, 'minute'],
    [24, 'hour'],
    [30, 'day'],
    [12, 'month'],
    [Infinity, 'year'],
  ];
  let n = sec;
  let label = 'second';
  for (const [step, name] of ranges) {
    if (n < step) {
      label = name;
      break;
    }
    n /= step;
  }
  const rounded = Math.floor(n);
  return `${rounded} ${label}${rounded === 1 ? '' : 's'} ago`;
}

export default function VideoCard({ video }) {
  return (
    <Link to={`/watch/${video.id}`} className="block group">
      <div className="aspect-video bg-surface rounded-xl overflow-hidden relative">
        {video.thumbnailUrl ? (
          <img
            src={video.thumbnailUrl}
            alt=""
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-muted text-xs">
            {video.status === 'processing' ? 'Processing…' : 'No preview'}
          </div>
        )}
        {video.duration ? (
          <span className="absolute bottom-2 right-2 px-1.5 py-0.5 bg-black/80 text-xs rounded">
            {formatDuration(video.duration)}
          </span>
        ) : null}
      </div>
      <div className="mt-2 flex gap-3">
        <div className="flex-1 min-w-0">
          <h3 className="font-medium leading-tight line-clamp-2 group-hover:text-white">{video.title}</h3>
          <p className="text-xs text-muted mt-1">{video.owner?.username || 'Unknown'}</p>
          <p className="text-xs text-muted">
            {formatCount(video.viewCount)} views · {timeAgo(video.publishedAt || video.createdAt)}
          </p>
        </div>
      </div>
    </Link>
  );
}
