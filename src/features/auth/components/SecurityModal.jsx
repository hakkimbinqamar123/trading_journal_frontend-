import { useEffect, useState } from 'react';
import {
  MIN_PASSWORD_LENGTH,
  authService,
  validatePasswordChange,
} from '../services/authService.js';

export default function SecurityModal({ user, onClose, onUserUpdated, onLoggedOut }) {
  const [sessions, setSessions] = useState(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmLogoutAll, setConfirmLogoutAll] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    authService
      .me()
      .then((res) => setSessions(res.active_sessions))
      .catch(() => {});
  }, []);

  async function updatePassword(e) {
    e.preventDefault();
    setError('');
    setMessage('');
    const validationError = validatePasswordChange({ newPassword, confirm });
    if (validationError) {
      setError(validationError);
      return;
    }
    setBusy(true);
    try {
      const res = await authService.changePassword({ currentPassword, newPassword });
      onUserUpdated(res.user);
      setCurrentPassword('');
      setNewPassword('');
      setConfirm('');
      setSessions(1);
      setMessage('Password updated and previous sessions revoked.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function logoutAll() {
    setBusy(true);
    try {
      await authService.logoutAll();
      onLoggedOut();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Account security">
      <div className="drawer" onClick={(e) => e.stopPropagation()}>
        <header className="drawer-head">
          <div>
            <h2>Account &amp; Security</h2>
            <p className="muted small-txt">{user.name} · {user.email}</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </header>

        <div className="drawer-body">
          <section className="cust-sec">
            <h3>Session Security</h3>
            <div className="sec-box">
              <div className="sec-row">
                <span>Access Token</span>
                <strong>JWT (15m in-memory)</strong>
              </div>
              <div className="sec-row">
                <span>Refresh Token</span>
                <strong>Rotating HttpOnly Cookie</strong>
              </div>
              <div className="sec-row">
                <span>Password Hashing</span>
                <strong>bcrypt (cost 12)</strong>
              </div>
              <div className="sec-row">
                <span>Active Refresh Sessions</span>
                <strong>{sessions === null ? '–' : sessions}</strong>
              </div>
            </div>
          </section>

          <section className="cust-sec">
            <h3>Change Password</h3>
            <form className="form" onSubmit={updatePassword}>
              <label>
                Current password
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  autoComplete="current-password"
                />
              </label>
              <label>
                New password
                <input
                  type="password"
                  required
                  minLength={MIN_PASSWORD_LENGTH}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
                  autoComplete="new-password"
                />
              </label>
              <label>
                Confirm new password
                <input
                  type="password"
                  required
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  autoComplete="new-password"
                />
              </label>
              {error && <p className="error">{error}</p>}
              {message && <p className="success-msg">{message}</p>}
              <button className="btn primary" disabled={busy}>
                {busy ? 'Updating…' : 'Update password'}
              </button>
            </form>
          </section>
        </div>

        <footer className="drawer-foot">
          {confirmLogoutAll ? (
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', width: '100%', justifyContent: 'space-between' }}>
              <span className="small-txt">Log out of all devices?</span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="button" className="btn" onClick={() => setConfirmLogoutAll(false)} disabled={busy}>
                  Cancel
                </button>
                <button type="button" className="btn danger" onClick={logoutAll} disabled={busy}>
                  {busy ? 'Logging out…' : 'Confirm'}
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="btn danger" onClick={() => setConfirmLogoutAll(true)} disabled={busy}>
              Log out all devices
            </button>
          )}
          <button type="button" className="btn" onClick={onClose}>Close</button>
        </footer>
      </div>
    </div>
  );
}
