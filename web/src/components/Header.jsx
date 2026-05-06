import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { api } from '../api/client.js';
import NotificationBell from './NotificationBell.jsx';

export default function Header() {
  const { user, logout } = useAuth();
  const [q, setQ] = useState('');
  const [suggest, setSuggest] = useState([]);
  const [open, setOpen] = useState(false);
  const formRef = useRef(null);
  const navigate = useNavigate();

  function onSearch(e) {
    e.preventDefault();
    if (q.trim()) {
      navigate(`/search?q=${encodeURIComponent(q.trim())}`);
      setOpen(false);
    }
  }

  function onSuggest(value) {
    if (!value) {
      setSuggest([]);
      return;
    }
    api
      .get('/videos/search/suggest', { params: { q: value } })
      .then(({ data }) => setSuggest(data.items || []))
      .catch(() => setSuggest([]));
  }

  useEffect(() => {
    const id = setTimeout(() => onSuggest(q.trim()), 150);
    return () => clearTimeout(id);
  }, [q]);

  useEffect(() => {
    function onClick(e) {
      if (formRef.current && !formRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  return (
    <header className="sticky top-0 z-30 bg-bg/95 backdrop-blur border-b border-border">
      <div className="flex items-center gap-4 px-4 h-14">
        <Link to="/" className="text-lg font-bold tracking-tight">
          <span className="text-accent">▶</span> VidStream
        </Link>

        <form ref={formRef} onSubmit={onSearch} className="flex-1 max-w-2xl mx-auto relative">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onFocus={() => setOpen(true)}
            placeholder="Search videos…"
            className="w-full h-9 px-3 bg-surface border border-border rounded-full text-sm focus:outline-none focus:ring-1 focus:ring-accent"
          />
          {open && suggest.length > 0 ? (
            <ul className="absolute left-0 right-0 top-10 bg-surface border border-border rounded-xl py-1 z-20 max-h-72 overflow-auto">
              {suggest.map((s) => (
                <li key={s}>
                  <button
                    type="button"
                    onClick={() => {
                      navigate(`/search?q=${encodeURIComponent(s.replace(/^#/, ''))}`);
                      setOpen(false);
                    }}
                    className="w-full text-left px-3 py-1.5 hover:bg-surface2 text-sm"
                  >
                    {s}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </form>

        <nav className="flex items-center gap-3">
          {user ? (
            <>
              <Link to="/upload" className="px-3 h-9 inline-flex items-center rounded-full bg-surface2 hover:bg-border text-sm font-medium">
                Upload
              </Link>
              <NotificationBell />
              <Link to="/studio" className="text-sm text-muted hover:text-white">
                Studio
              </Link>
              <Link to={`/c/${user.username}`} className="text-sm font-medium">
                @{user.username}
              </Link>
              <button onClick={logout} className="text-sm text-muted hover:text-white">
                Sign out
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="text-sm text-muted hover:text-white">
                Sign in
              </Link>
              <Link
                to="/register"
                className="px-3 h-9 inline-flex items-center rounded-full bg-accent hover:opacity-90 text-sm font-medium"
              >
                Get started
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
