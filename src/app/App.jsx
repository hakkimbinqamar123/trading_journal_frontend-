import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react';
import { Toast } from '../shared';
import { AuthScreen, LogoutConfirmModal, authService } from '../features/auth';
import {
  applyThemeConfig,
  dashboardService,
  loadDashboardConfig,
  saveDashboardConfig,
} from '../features/dashboard';
import { invalidateNotesCache } from '../features/notes';
import { invalidateTradeCaches } from '../features/trades';
import MobileBar from './components/MobileBar.jsx';
import Sidebar from './components/Sidebar.jsx';
import { useHashNavigation } from './hooks/useHashNavigation.js';

const Dashboard = lazy(() => import('../features/dashboard/components/Dashboard.jsx'));
const CapitalPlan = lazy(() => import('../features/capital/components/CapitalPlan.jsx'));
const NotesPage = lazy(() => import('../features/notes/components/NotesPage.jsx'));
const MarketCalendar = lazy(() => import('../features/market/components/MarketCalendar.jsx'));
const TradeList = lazy(() => import('../features/trades/components/TradeList.jsx'));
const TradeForm = lazy(() => import('../features/trades/components/TradeForm.jsx'));
const TradeDetail = lazy(() => import('../features/trades/components/TradeDetail.jsx'));
const ChatSidebar = lazy(() => import('../features/ai-coach/components/ChatSidebar.jsx'));
const SecurityModal = lazy(() => import('../features/auth/components/SecurityModal.jsx'));

export default function App() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [securityOpen, setSecurityOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(() => {
    try {
      const saved = localStorage.getItem('trading_journal_chat_open');
      if (saved !== null) return saved === 'true';
    } catch {
      // ignore
    }
    return typeof window !== 'undefined' ? window.innerWidth >= 1280 : false;
  });
  const [chatContext, setChatContext] = useState({ filters: null, data: null });
  const [stockSearchInput, setStockSearchInput] = useState('');
  const [stockQuery, setStockQuery] = useState('');
  const [knownSymbols, setKnownSymbols] = useState([]);
  const [config, setConfig] = useState(loadDashboardConfig);
  const [toast, setToast] = useState(null);

  const closeSidebar = useCallback(() => setSidebarOpen(false), []);
  const { view, returnView, resetToken, go, clearResetTokenFromUrl } = useHashNavigation({
    onNavigate: closeSidebar,
  });

  useEffect(() => {
    if (!toast) return undefined;
    const id = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    authService.onAuthExpired(() => {
      invalidateTradeCaches();
      invalidateNotesCache();
      setUser(null);
      setSecurityOpen(false);
      setLogoutConfirmOpen(false);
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

  useEffect(() => {
    try {
      localStorage.setItem('trading_journal_chat_open', String(chatOpen));
    } catch {
      // ignore
    }
  }, [chatOpen]);

  useEffect(() => {
    const t = setTimeout(() => {
      setStockQuery(stockSearchInput.trim());
    }, 180);
    return () => clearTimeout(t);
  }, [stockSearchInput]);

  useEffect(() => {
    if (!user?.id) return;
    dashboardService
      .getDashboard({})
      .then((res) => {
        if (Array.isArray(res?.filters?.symbols)) {
          setKnownSymbols(res.filters.symbols);
        }
      })
      .catch(() => {});
  }, [user?.id]);

  const confirmLogout = useCallback(async () => {
    setLoggingOut(true);
    try {
      await authService.logout();
      invalidateTradeCaches();
      invalidateNotesCache();
      setUser(null);
      setSecurityOpen(false);
      setLogoutConfirmOpen(false);
    } finally {
      setLoggingOut(false);
    }
  }, []);

  const clearStockSearch = useCallback(() => {
    setStockSearchInput('');
    setStockQuery('');
  }, []);

  const openDetailFromDashboard = useCallback((id) => go('detail', id, 'dashboard'), [go]);
  const openDetailFromList = useCallback((id) => go('detail', id, 'list'), [go]);
  const openDetailFromCapital = useCallback((id) => go('detail', id, 'capital'), [go]);
  const openNewFromDashboard = useCallback(() => go('new', undefined, 'dashboard'), [go]);
  const openNewFromCapital = useCallback(() => go('new', undefined, 'capital'), [go]);
  const openCapital = useCallback(() => go('capital'), [go]);
  const openMarket = useCallback(() => go('market'), [go]);
  const openChat = useCallback(() => setChatOpen(true), []);
  const closeChat = useCallback(() => setChatOpen(false), []);
  const toggleChat = useCallback(() => setChatOpen((v) => !v), []);
  const handleCurrencyChange = useCallback(
    (nextCur) => setConfig((p) => ({ ...p, currency: nextCur })),
    []
  );

  const currency = config.currency || '₹';

  const handleTradeSaved = useCallback(
    (res) => {
      go('list');
      setToast({
        title: 'Trade saved!',
        subtitle: res?.ai_pending
          ? 'AI auto-fill & chart analysis are running in the background.'
          : 'Your trade has been added to the journal.',
      });
    },
    [go]
  );

  const sidebarChatContext = useMemo(
    () => ({
      ...chatContext,
      filters: { ...(chatContext?.filters || {}), search: stockQuery },
    }),
    [chatContext, stockQuery]
  );

  if (checkingAuth) {
    return (
      <div className="shell">
        <p className="empty">Checking session…</p>
      </div>
    );
  }

  if (resetToken || !user) {
    return (
      <AuthScreen
        initialResetToken={resetToken}
        onClearResetToken={clearResetTokenFromUrl}
        onAuthenticated={(u) => {
          clearResetTokenFromUrl();
          setUser(u);
          go('dashboard');
        }}
      />
    );
  }

  return (
    <div className="app-layout">
      <Sidebar
        user={user}
        viewName={view.name}
        isOpen={sidebarOpen}
        chatOpen={chatOpen}
        onClose={closeSidebar}
        onNavigate={go}
        onOpenMarket={openMarket}
        onToggleChat={toggleChat}
        onOpenSecurity={() => setSecurityOpen(true)}
        onRequestLogout={() => setLogoutConfirmOpen(true)}
      />

      <div className="app-content">
        <MobileBar
          onToggleSidebar={() => setSidebarOpen((v) => !v)}
          onNavigate={go}
          onToggleChat={toggleChat}
        />

        <main className="app-main">
          <Suspense fallback={<p className="empty">Loading view…</p>}>
            {view.name === 'dashboard' && (
              <Dashboard
                config={config}
                setConfig={setConfig}
                stockQuery={stockQuery}
                stockSearchInput={stockSearchInput}
                onStockSearchChange={setStockSearchInput}
                onClearStockSearch={clearStockSearch}
                knownSymbols={knownSymbols}
                onOpenTrade={openDetailFromDashboard}
                onNewTrade={openNewFromDashboard}
                onOpenCapital={openCapital}
                onOpenMarket={openMarket}
                onContextChange={setChatContext}
              />
            )}
            {view.name === 'list' && (
              <TradeList
                currency={currency}
                stockQuery={stockQuery}
                onClearStockSearch={clearStockSearch}
                onOpen={openDetailFromList}
              />
            )}
            {view.name === 'capital' && (
              <CapitalPlan
                currency={currency}
                stockQuery={stockQuery}
                onClearStockSearch={clearStockSearch}
                onOpenTrade={openDetailFromCapital}
                onNewTrade={openNewFromCapital}
                onCurrencyChange={handleCurrencyChange}
              />
            )}
            {view.name === 'notes' && <NotesPage initialNoteId={view.id} />}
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
          </Suspense>
        </main>
      </div>

      <Suspense fallback={null}>
        <ChatSidebar
          userId={user.id}
          isOpen={chatOpen}
          onOpen={openChat}
          onClose={closeChat}
          chatContext={sidebarChatContext}
          currency={currency}
        />
      </Suspense>

      <Toast toast={toast} onDismiss={() => setToast(null)} />

      {securityOpen && (
        <Suspense fallback={null}>
          <SecurityModal
            user={user}
            onClose={() => setSecurityOpen(false)}
            onUserUpdated={setUser}
            onLoggedOut={() => {
              invalidateTradeCaches();
              invalidateNotesCache();
              setUser(null);
              setSecurityOpen(false);
            }}
          />
        </Suspense>
      )}

      <LogoutConfirmModal
        open={logoutConfirmOpen}
        userEmail={user.email}
        loggingOut={loggingOut}
        onCancel={() => setLogoutConfirmOpen(false)}
        onConfirm={confirmLogout}
      />
    </div>
  );
}
