import { useEffect, useState } from 'react';
import { getMarketStatus } from './core/indianMarket.js';
import { authService } from './modules/auth/auth.service.js';
import AuthScreen from './modules/auth/AuthScreen.jsx';
import SecurityModal from './modules/auth/SecurityModal.jsx';
import {
  applyThemeConfig,
  loadDashboardConfig,
  saveDashboardConfig,
} from './modules/dashboard/dashboard.service.js';
import Dashboard from './modules/dashboard/Dashboard.jsx';
import CapitalPlan from './modules/capital/CapitalPlan.jsx';
import MarketCalendar from './modules/market/MarketCalendar.jsx';
import TradeList from './modules/trades/TradeList.jsx';
import TradeForm from './modules/trades/TradeForm.jsx';
import TradeDetail from './modules/trades/TradeDetail.jsx';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: 'grid' },
  { id: 'list', label: 'Trades', icon: 'list' },
  { id: 'new', label: 'Log Trade', icon: 'plus' },
  { id: 'capital', label: 'Capital & Risk', icon: 'shield' },
  { id: 'market', label: 'NSE / BSE & IST', icon: 'clock' },
];

function NavIcon({ name }) {
  switch (name) {
    case 'grid':
      return (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="3" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="3" width="7" height="7" rx="1" />
          <rect x="3" y="14" width="7" height="7" rx="1" />
          <rect x="14" y="14" width="7" height="7" rx="1" />
        </svg>
      );
    case 'list':
      return (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
          <line x1="8" y1="6" x2="21" y2="6" />
          <line x1="8" y1="12" x2="21" y2="12" />
          <line x1="8" y1="18" x2="21" y2="18" />
          <circle cx="4" cy="6" r="1" />
          <circle cx="4" cy="12" r="1" />
          <circle cx="4" cy="18" r="1" />
        </svg>
      );
    case 'plus':
      return (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="9" />
          <line x1="12" y1="8" x2="12" y2="16" />
          <line x1="8" y1="12" x2="16" y2="12" />
        </svg>
      );
    case 'shield':
      return (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
      );
    case 'clock':
      return (
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
          <circle cx="12" cy="12" r="9" />
          <polyline points="12 7 12 12 15 15" />
        </svg>
      );
    default:
      return null;
  }
}

export default function App() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [securityOpen, setSecurityOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [view, setView] = useState({ name: 'dashboard', origin: 'dashboard' });
  const [config, setConfig] = useState(loadDashboardConfig);
  const [now, setNow] = useState(() => new Date());
  const [toast, setToast] = useState(null);

  useEffect(() => {
    if (!toast) return undefined;
    const id = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    authService.onAuthExpired(() => {
      setUser(null);
      setSecurityOpen(false);
    });
    authService
      .restoreSession()
      .then((data) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setCheckingAuth(false));
  }, []);

  useEffect(() => {
    saveDashboardConfig(config);
  }, [config]);

  useEffect(() => {
    applyThemeConfig(config);
  }, [config]);

  const go = (name, id, origin) => {
    setSidebarOpen(false);
    setView((prev) => ({
      name,
      id,
      origin:
        origin ??
        (['dashboard', 'list', 'capital', 'market'].includes(name) ? name : prev.origin),
    }));
  };

  async function logout() {
    await authService.logout();
    setUser(null);
    setSecurityOpen(false);
  }

  if (checkingAuth) {
    return (
      <div className="shell">
        <p className="empty">Checking session…</p>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen onAuthenticated={(u) => { setUser(u); go('dashboard'); }} />;
  }

  const market = getMarketStatus(now);
  const returnView = ['list', 'capital', 'market'].includes(view.origin) ? view.origin : 'dashboard';
  const currency = config.currency || '₹';

  const handleTradeSaved = (res) => {
    go('list');
    setToast({
      title: 'Trade saved!',
      subtitle: res?.ai_pending
        ? 'AI auto-fill & chart analysis are running in the background.'
        : 'Your trade has been added to the journal.',
    });
  };

  return (
    <div className="app-layout">
      {sidebarOpen && (
        <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />
      )}

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`} aria-label="Sidebar navigation">
        <div className="sidebar-brand">
          <button className="brand" onClick={() => go('dashboard')}>Trade Journal</button>
          <span className="exch-tag">NSE · BSE</span>
        </div>

        <button
          type="button"
          className="sidebar-ist-card"
          onClick={() => go('market')}
          title="Open NSE/BSE Market Calendar"
        >
          <div className="sidebar-ist-top">
            <strong>{market.ist.timeLabel}</strong>
            <span className={`mkt-pill ${market.tone}`}>{market.status}</span>
          </div>
          <div className="muted small-txt">{market.ist.fullDateLabel}</div>
          {market.holiday && (
            <div className="small-txt loss" style={{ marginTop: '2px' }}>
              Holiday: {market.holiday.name}
            </div>
          )}
        </button>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => {
            const active =
              view.name === item.id ||
              (item.id === 'list' && (view.name === 'detail' || view.name === 'edit'));
            return (
              <button
                key={item.id}
                type="button"
                className={`side-link ${active ? 'on' : ''}`}
                onClick={() => go(item.id)}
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
            className="side-link"
            onClick={() => { setSidebarOpen(false); setSecurityOpen(true); }}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 20c0-4 3.6-7 8-7s8 3 8 7" />
            </svg>
            <span className="truncate">{user.name}</span>
          </button>
          <button type="button" className="btn" onClick={logout} style={{ width: '100%' }}>
            Log out
          </button>
        </div>
      </aside>

      <div className="app-content">
        <header className="mobile-bar">
          <button
            type="button"
            className="icon-btn"
            onClick={() => setSidebarOpen((v) => !v)}
            aria-label="Toggle menu"
          >
            ☰
          </button>
          <button className="brand" onClick={() => go('dashboard')}>Trade Journal</button>
          <button type="button" className="btn primary" onClick={() => go('new')}>
            + Trade
          </button>
        </header>

        <main className="app-main">
          {view.name === 'dashboard' && (
            <Dashboard
              config={config}
              setConfig={setConfig}
              onOpenTrade={(id) => go('detail', id, 'dashboard')}
              onNewTrade={() => go('new', undefined, 'dashboard')}
              onOpenCapital={() => go('capital')}
              onOpenMarket={() => go('market')}
            />
          )}
          {view.name === 'list' && (
            <TradeList
              currency={currency}
              onOpen={(id) => go('detail', id, 'list')}
            />
          )}
          {view.name === 'capital' && (
            <CapitalPlan
              currency={currency}
              onOpenTrade={(id) => go('detail', id, 'capital')}
              onNewTrade={() => go('new', undefined, 'capital')}
              onCurrencyChange={(nextCur) => setConfig((p) => ({ ...p, currency: nextCur }))}
            />
          )}
          {view.name === 'market' && <MarketCalendar />}
          {view.name === 'new' && (
            <TradeForm
              currency={currency}
              onSaved={handleTradeSaved}
              onCancel={() => go(returnView)}
            />
          )}
          {view.name === 'edit' && (
            <TradeForm
              tradeId={view.id}
              currency={currency}
              onSaved={handleTradeSaved}
              onCancel={() => go('detail', view.id)}
            />
          )}
          {view.name === 'detail' && (
            <TradeDetail
              id={view.id}
              currency={currency}
              onEdit={() => go('edit', view.id)}
              onDeleted={() => go(returnView)}
              onBack={() => go(returnView)}
            />
          )}
        </main>
      </div>

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <div className="toast-body">
            <strong>{toast.title}</strong>
            <span>{toast.subtitle}</span>
          </div>
          <button type="button" className="icon-btn" onClick={() => setToast(null)} aria-label="Dismiss">
            ✕
          </button>
        </div>
      )}

      {securityOpen && (
        <SecurityModal
          user={user}
          onClose={() => setSecurityOpen(false)}
          onUserUpdated={setUser}
          onLoggedOut={() => { setUser(null); setSecurityOpen(false); }}
        />
      )}
    </div>
  );
}
