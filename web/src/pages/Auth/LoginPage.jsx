import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext.jsx';

export default function LoginPage() {
  const { login } = useAuth();
  const [emailOrUsername, setIdent] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/feed';

  async function onSubmit(e) {
    e.preventDefault();
    setErr('');
    setBusy(true);
    try {
      await login(emailOrUsername, password);
      navigate(from, { replace: true });
    } catch (e) {
      setErr(e.response?.data?.error?.message || 'Login failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="max-w-md mx-auto mt-16 p-6 bg-surface rounded-2xl border border-border">
      <h1 className="text-2xl font-bold mb-1">Sign in</h1>
      <p className="text-sm text-muted mb-6">Welcome back.</p>
      <form onSubmit={onSubmit} className="space-y-3">
        <label className="block">
          <span className="text-sm text-muted">Email or username</span>
          <input
            value={emailOrUsername}
            onChange={(e) => setIdent(e.target.value)}
            className="mt-1 w-full h-10 px-3 bg-bg border border-border rounded focus:outline-none focus:ring-1 focus:ring-accent"
            autoFocus
            required
          />
        </label>
        <label className="block">
          <span className="text-sm text-muted">Password</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="mt-1 w-full h-10 px-3 bg-bg border border-border rounded focus:outline-none focus:ring-1 focus:ring-accent"
            required
          />
        </label>
        {err ? <div className="text-sm text-accent">{err}</div> : null}
        <button
          disabled={busy}
          className="w-full h-10 bg-accent rounded font-medium disabled:opacity-50"
          type="submit"
        >
          {busy ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p className="mt-4 text-sm text-muted">
        No account?{' '}
        <Link to="/register" className="text-white underline">
          Create one
        </Link>
        .
      </p>
    </div>
  );
}
