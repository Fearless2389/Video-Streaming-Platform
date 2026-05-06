import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import useNotifications from '../hooks/useNotifications.js';

function timeAgoShort(ts) {
  const sec = Math.max(0, (Date.now() - ts) / 1000);
  if (sec < 60) return `${Math.floor(sec)}s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m`;
  return `${Math.floor(sec / 3600)}h`;
}

export default function NotificationBell() {
  const { items, unread, markAllRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    function onClick(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => {
          setOpen((v) => !v);
          if (!open) markAllRead();
        }}
        aria-label="Notifications"
        className="relative w-9 h-9 grid place-items-center rounded-full hover:bg-surface text-muted hover:text-white"
      >
        🔔
        {unread > 0 ? (
          <span className="absolute -top-0.5 -right-0.5 min-w-4 h-4 px-1 bg-accent text-[10px] rounded-full grid place-items-center font-bold">
            {unread > 9 ? '9+' : unread}
          </span>
        ) : null}
      </button>

      {open ? (
        <div className="absolute right-0 mt-2 w-80 max-h-96 overflow-auto bg-surface border border-border rounded-xl shadow-xl z-30">
          <div className="px-3 py-2 border-b border-border text-sm font-semibold">Notifications</div>
          {items.length === 0 ? (
            <div className="px-3 py-6 text-sm text-muted text-center">You're all caught up.</div>
          ) : (
            items.map((n, i) => {
              if (n.kind === 'new-video') {
                return (
                  <Link
                    key={i}
                    to={`/watch/${n.payload.videoId}`}
                    onClick={() => setOpen(false)}
                    className="flex gap-3 p-3 hover:bg-surface2 border-b border-border"
                  >
                    <div className="w-20 aspect-video bg-bg rounded overflow-hidden shrink-0">
                      {n.payload.thumbnailUrl ? (
                        <img src={n.payload.thumbnailUrl} alt="" className="w-full h-full object-cover" />
                      ) : null}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs text-muted">@{n.payload.owner?.username} uploaded</div>
                      <div className="text-sm font-medium truncate">{n.payload.title}</div>
                      <div className="text-[10px] text-muted">{timeAgoShort(n.ts)} ago</div>
                    </div>
                  </Link>
                );
              }
              if (n.kind === 'new-comment') {
                return (
                  <Link
                    key={i}
                    to={`/watch/${n.payload.videoId}`}
                    onClick={() => setOpen(false)}
                    className="block p-3 hover:bg-surface2 border-b border-border"
                  >
                    <div className="text-xs text-muted">@{n.payload.comment.username} commented on</div>
                    <div className="text-sm font-medium truncate">{n.payload.videoTitle}</div>
                    <div className="text-xs text-muted truncate mt-1">{n.payload.comment.text}</div>
                    <div className="text-[10px] text-muted mt-1">{timeAgoShort(n.ts)} ago</div>
                  </Link>
                );
              }
              return null;
            })
          )}
        </div>
      ) : null}
    </div>
  );
}
