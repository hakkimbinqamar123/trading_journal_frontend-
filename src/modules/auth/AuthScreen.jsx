import { useState } from 'react';
import {
  MIN_PASSWORD_LENGTH,
  authService,
  validateRegistration,
} from './auth.service.js';

export default function AuthScreen({ onAuthenticated }) {
  const [mode, setMode] = useState('login'); // 'login' | 'register'
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (mode === 'register') {
      const validationError = validateRegistration({ name, email, password, confirm });
      if (validationError) {
        setError(validationError);
        return;
      }
    }

    setBusy(true);
    try {
      const data =
        mode === 'register'
          ? await authService.register({ name, email, password })
          : await authService.login({ email, password });
      onAuthenticated(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-head">
          <h1>Trade Journal</h1>
          <p className="muted">Sign in to access your trades, P&amp;L dashboard, budget, and AI coach.</p>
        </div>

        <div className="seg auth-seg" role="tablist">
          <button
            type="button"
            className={mode === 'login' ? 'seg-btn on' : 'seg-btn'}
            onClick={() => { setMode('login'); setError(''); }}
          >
            Sign in
          </button>
          <button
            type="button"
            className={mode === 'register' ? 'seg-btn on' : 'seg-btn'}
            onClick={() => { setMode('register'); setError(''); }}
          >
            Create account
          </button>
        </div>

        <form className="form" onSubmit={submit}>
          {mode === 'register' && (
            <label>
              Name
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                autoComplete="name"
              />
            </label>
          )}
          <label>
            Email
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="trader@example.com"
              autoComplete="email"
            />
          </label>
          <label>
            Password
            <input
              type="password"
              required
              minLength={mode === 'register' ? MIN_PASSWORD_LENGTH : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'register' ? `At least ${MIN_PASSWORD_LENGTH} characters` : 'Your password'}
              autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
            />
          </label>
          {mode === 'register' && (
            <label>
              Confirm password
              <input
                type="password"
                required
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder="Repeat password"
                autoComplete="new-password"
              />
            </label>
          )}

          {error && <p className="error">{error}</p>}

          <button className="btn primary auth-submit" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'register' ? 'Create account' : 'Sign in'}
          </button>
        </form>

        <p className="auth-foot muted">
          Secured with bcrypt password hashing, short-lived JWT access tokens, and rotating HttpOnly refresh tokens.
        </p>
      </div>
    </div>
  );
}
