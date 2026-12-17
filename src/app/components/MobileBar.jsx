export default function MobileBar({ onToggleSidebar, onNavigate, onToggleChat }) {
  return (
    <header className="mobile-bar">
      <button
        type="button"
        className="icon-btn"
        onClick={onToggleSidebar}
        aria-label="Toggle menu"
      >
        ☰
      </button>
      <button className="brand" onClick={() => onNavigate('dashboard')}>
        Trade Journal
      </button>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
        <button type="button" className="btn ghost btn-sm" onClick={onToggleChat}>
          AI Coach
        </button>
        <button type="button" className="btn primary" onClick={() => onNavigate('new')}>
          + Trade
        </button>
      </div>
    </header>
  );
}
