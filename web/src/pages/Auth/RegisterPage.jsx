import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext.jsx';

export default function RegisterPage() {
  const { register } = useAuth();
  const [form, setForm] = useState({ username: '', email: '', password: '', channelName: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  function update(field) {
    return (e) => setForm((f) => ({ ...f, [field]: e.target.value }));
  }

  async function onSubmit(e) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await register(form);
      navigate('/feed', { replace: true });
    } catch (e) {
      setErr(e.response?.data?.error?.message || 'Registration failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-md mx-auto mt-16 p-6 bg-surface rounded-2xl border border-border">
      <h1 className="text-2xl font-bold mb-1">Create your account</h1>
      <p className="text-sm text-muted mb-6">Start uploading and subscribing.</p>
      <form onSubmit={onSubmit} className="space-y-3">
        {[
          { f: 'username', label: 'Username', type: 'text', auto: true },
          { f: 'email', label: 'Email', type: 'email' },
          { f: 'password', label: 'Password (min 8)', type: 'password' },
          { f: 'channelName', label: 'Channel name (optional)', type: 'text', optional: true },
        ].map(({ f, label, type, auto, optional }) => (
          <label key={f} className="block">
            <span className="text-sm text-muted">{label}</span>
            <input
              type={type}
              value={form[f]}
              onChange={update(f)}
              autoFocus={auto}
              required={!optional}
              className="mt-1 w-full h-10 px-3 bg-bg border border-border rounded focus:outline-none focus:ring-1 focus:ring-accent"
            />
          </label>
        ))}
        {err ? <div className="text-sm text-accent">{err}</div> : null}
        <button
          disabled={busy}
          className="w-full h-10 bg-accent rounded font-medium disabled:opacity-50"
          type="submit"
        >
          {busy ? 'Creating…' : 'Create account'}
        </button>
      </form>
      <p className="mt-4 text-sm text-muted">
        Already have one?{' '}
        <Link to="/login" className="text-white underline">
          Sign in
        </Link>
        .
      </p>
    </div>
  );
}
