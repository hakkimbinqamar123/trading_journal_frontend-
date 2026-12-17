export default function Toast({ toast, onDismiss }) {
  if (!toast) return null;

  return (
    <div className="toast" role="status" aria-live="polite">
      <div className="toast-body">
        <strong>{toast.title}</strong>
        <span>{toast.subtitle}</span>
      </div>
      <button type="button" className="icon-btn" onClick={onDismiss} aria-label="Dismiss">
        ✕
      </button>
    </div>
  );
}
