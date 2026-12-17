import { useEffect, useState } from 'react';
import {
  MIN_PASSWORD_LENGTH,
  authService,
  validatePasswordChange,
  validateRegistration,
} from '../services/authService.js';

export default function AuthScreen({ initialResetToken = '', onClearResetToken, onAuthenticated }) {
  const [mode, setMode] = useState(initialResetToken ? 'reset' : 'login'); // 'login' | 'register' | 'forgot' | 'reset'
  const [resetToken, setResetToken] = useState(initialResetToken);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [devResetLink, setDevResetLink] = useState('');

  useEffect(() => {
    if (initialResetToken) {
      setResetToken(initialResetToken);
      setMode('reset');
      setPassword('');
      setConfirm('');
      setError('');
      setInfo('');
    }
  }, [initialResetToken]);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    setDevResetLink('');

    if (mode === 'forgot') {
      if (!String(email || '').trim().includes('@')) {
        setError('Please enter a valid email address.');
        return;
      }
      setBusy(true);
      try {
        const res = await authService.forgotPassword(email);
        setInfo(res.message || 'Password reset link sent.');
        if (res.devResetLink) setDevResetLink(res.devResetLink);
      } catch (err) {
        setError(err.message);
      } finally {
        setBusy(false);
      }
      return;
    }

    if (mode === 'reset') {
      const validationError = validatePasswordChange({ newPassword: password, confirm });
      if (validationError) {
        setError(validationError);
        return;
      }
      setBusy(true);
      try {
        const res = await authService.resetPassword({ token: resetToken, newPassword: password });
        setPassword('');
        setConfirm('');
        setResetToken('');
        onClearResetToken?.();
        setMode('login');
        setInfo(res.message || 'Password reset successfully. Please sign in.');
      } catch (err) {
        setError(err.message);
      } finally {
        setBusy(false);
      }
      return;
    }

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

  function openMode(nextMode) {
    setMode(nextMode);
    setError('');
    setInfo('');
    setDevResetLink('');
    if (nextMode !== 'reset' && resetToken) {
      setResetToken('');
      onClearResetToken?.();
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-head">
          <h1>Trade Journal</h1>
          <p className="muted">
            {mode === 'forgot'
              ? 'Enter your account email to receive a password reset link.'
              : mode === 'reset'
              ? 'Choose a strong new password for your account.'
              : 'Sign in to access your trades, P&L dashboard, budget, and AI coach.'}
          </p>
        </div>

        {(mode === 'login' || mode === 'register') && (
          <div className="seg auth-seg" role="tablist">
            <button
              type="button"
              className={mode === 'login' ? 'seg-btn on' : 'seg-btn'}
              onClick={() => openMode('login')}
            >
              Sign in
            </button>
            <button
              type="button"
              className={mode === 'register' ? 'seg-btn on' : 'seg-btn'}
              onClick={() => openMode('register')}
            >
              Create account
            </button>
          </div>
        )}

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

          {(mode === 'login' || mode === 'register' || mode === 'forgot') && (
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
          )}

          {(mode === 'login' || mode === 'register' || mode === 'reset') && (
            <label>
              {mode === 'reset' ? 'New password' : 'Password'}
              <input
                type="password"
                required
                minLength={mode === 'register' || mode === 'reset' ? MIN_PASSWORD_LENGTH : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  mode === 'register' || mode === 'reset'
                    ? `At least ${MIN_PASSWORD_LENGTH} characters`
                    : 'Your password'
                }
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              />
            </label>
          )}

          {(mode === 'register' || mode === 'reset') && (
            <label>
              {mode === 'reset' ? 'Confirm new password' : 'Confirm password'}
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

          {mode === 'login' && (
            <div className="auth-link-row">
              <button type="button" className="link-sm" onClick={() => openMode('forgot')}>
                Forgot password?
              </button>
            </div>
          )}

          {error && <p className="error">{error}</p>}
          {info && (
            <div className="success-msg">
              <div>{info}</div>
              {devResetLink && (
                <div style={{ marginTop: '6px', wordBreak: 'break-all' }}>
                  <a
                    href={devResetLink}
                    onClick={(e) => {
                      e.preventDefault();
                      const match = devResetLink.match(/reset-password\/([^/?#]+)/);
                      if (match?.[1]) {
                        setResetToken(match[1]);
                        setMode('reset');
                        setInfo('');
                        setDevResetLink('');
                      }
                    }}
                  >
                    {devResetLink}
                  </a>
                </div>
              )}
            </div>
          )}

          <button className="btn primary auth-submit" disabled={busy}>
            {busy
              ? 'Please wait…'
              : mode === 'register'
              ? 'Create account'
              : mode === 'forgot'
              ? 'Send reset link'
              : mode === 'reset'
              ? 'Reset password'
              : 'Sign in'}
          </button>

          {(mode === 'forgot' || mode === 'reset') && (
            <button
              type="button"
              className="btn ghost"
              onClick={() => openMode('login')}
              disabled={busy}
            >
              Back to sign in
            </button>
          )}
        </form>

        <p className="auth-foot muted">
          Secured with bcrypt password hashing, short-lived JWT access tokens, and rotating HttpOnly refresh tokens.
        </p>
      </div>
    </div>
  );
}
