import { useEffect } from 'react';

export default function LogoutConfirmModal({ open, userEmail, loggingOut, onCancel, onConfirm }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !loggingOut) {
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, loggingOut, onCancel]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop center"
      onClick={() => !loggingOut && onCancel()}
      role="dialog"
      aria-modal="true"
      aria-label="Confirm log out"
    >
      <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
        <h2>Confirm Log Out</h2>
        <p className="muted" style={{ margin: '6px 0 18px' }}>
          Are you sure you want to log out of your Trade Journal account ({userEmail})?
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
          <button
            type="button"
            className="btn"
            onClick={onCancel}
            disabled={loggingOut}
            autoFocus
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn danger"
            onClick={onConfirm}
            disabled={loggingOut}
          >
            {loggingOut ? 'Logging out…' : 'Yes, log out'}
          </button>
        </div>
      </div>
    </div>
  );
}
