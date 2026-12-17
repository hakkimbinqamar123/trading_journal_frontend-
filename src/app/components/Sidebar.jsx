import { SidebarIstClock } from '../../features/market';
import { NAV_ITEMS } from '../config/navigation.js';
import NavIcon from './NavIcon.jsx';

export default function Sidebar({
  user,
  viewName,
  isOpen,
  chatOpen,
  onClose,
  onNavigate,
  onOpenMarket,
  onToggleChat,
  onOpenSecurity,
  onRequestLogout,
}) {
  return (
    <>
      {isOpen && <div className="sidebar-backdrop" onClick={onClose} />}

      <aside className={`sidebar ${isOpen ? 'open' : ''}`} aria-label="Sidebar navigation">
        <div className="sidebar-brand">
          <button className="brand" onClick={() => onNavigate('dashboard')}>
            Trade Journal
          </button>
        </div>

        <SidebarIstClock onOpenMarket={onOpenMarket} />

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => {
            const active =
              viewName === item.id ||
              (item.id === 'list' && (viewName === 'detail' || viewName === 'edit'));
            return (
              <button
                key={item.id}
                type="button"
                className={`side-link ${active ? 'on' : ''}`}
                onClick={() => onNavigate(item.id)}
              >
                <NavIcon name={item.icon} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className={`side-link ${chatOpen ? 'on' : ''}`}
            onClick={() => {
              onClose();
              onToggleChat();
            }}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
            </svg>
            <span>{chatOpen ? 'Close AI Coach' : 'AI Coach'}</span>
          </button>
          <button
            type="button"
            className="side-link"
            onClick={() => {
              onClose();
              onOpenSecurity();
            }}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
            </svg>
            <span className="truncate">{user.name}</span>
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => {
              onClose();
              onRequestLogout();
            }}
            style={{ width: '100%' }}
          >
            Log out
          </button>
        </div>
      </aside>
    </>
  );
}
