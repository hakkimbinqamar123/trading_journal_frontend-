import { buildQuery, httpClient, readJson, writeJson } from '../../../shared';

export const DASHBOARD_STORAGE_KEY = 'trading_journal_dashboard_v2';
export const NOTES_STORAGE_KEY = 'trading_journal_rules_notes_v1';

export const CURRENCIES = [
  { value: '₹', label: '₹ (INR)' },
  { value: '$', label: '$ (USD)' },
  { value: '€', label: '€ (EUR)' },
  { value: '£', label: '£ (GBP)' },
  { value: '¥', label: '¥ (JPY)' },
  { value: 'USDT ', label: 'USDT' },
];

export const ACCENTS = [
  { id: 'blue', label: 'Ocean Blue', light: '#2f5d9e', dark: '#7aa7e6' },
  { id: 'emerald', label: 'Emerald', light: '#1f7a5c', dark: '#4fc79b' },
  { id: 'indigo', label: 'Indigo', light: '#4338ca', dark: '#818cf8' },
  { id: 'amber', label: 'Amber', light: '#b45309', dark: '#f59e0b' },
  { id: 'slate', label: 'Slate', light: '#334155', dark: '#94a3b8' },
];

export const WIDGET_CATALOG = [
  {
    id: 'kpi-summary',
    title: 'Profit & Loss KPIs',
    description: 'Key metrics: Closed & Open Net P&L, win rate, drawdown, and streaks.',
    defaultSpan: 3,
    defaultVisible: true,
  },
  {
    id: 'open-trades-pnl',
    title: 'Open Trades Net P&L',
    description: 'Dedicated view of all open positions, live CMP, and net unrealized P&L.',
    defaultSpan: 2,
    defaultVisible: true,
  },
  {
    id: 'equity-curve',
    title: 'Cumulative P&L (Equity Curve)',
    description: 'Interactive equity & drawdown chart across closed trades.',
    defaultSpan: 2,
    defaultVisible: true,
  },
  {
    id: 'capital-allocation',
    title: 'Capital & Risk Allocation',
    description: 'Initial capital, deployed vs available balance, and active trade slots.',
    defaultSpan: 1,
    defaultVisible: true,
  },
  {
    id: 'risk-reward-analysis',
    title: 'Risk vs Reward & Capital Curve',
    description: 'Compare planned 1:2 R:R and risk against actual win/loss averages.',
    defaultSpan: 2,
    defaultVisible: true,
  },
  {
    id: 'pnl-bars',
    title: 'Profit & Loss by Period',
    description: 'Daily, monthly, or per-trade profit and loss bar chart.',
    defaultSpan: 2,
    defaultVisible: true,
  },
  {
    id: 'win-loss-breakdown',
    title: 'Win / Loss & Gross P&L',
    description: 'Win/loss ratio donut, gross profit vs gross loss, and expectancy.',
    defaultSpan: 1,
    defaultVisible: true,
  },
  {
    id: 'pnl-calendar',
    title: 'P&L Calendar Heatmap',
    description: 'Monthly calendar highlighting profitable and losing trading days.',
    defaultSpan: 2,
    defaultVisible: true,
  },
  {
    id: 'market-status',
    title: 'NSE / BSE Market Status (IST)',
    description: 'Live Indian Standard Time, session status, and upcoming holidays.',
    defaultSpan: 1,
    defaultVisible: true,
  },
  {
    id: 'setup-performance',
    title: 'P&L by Setup',
    description: 'Compare net P&L and win rate across your trading setups.',
    defaultSpan: 1,
    defaultVisible: true,
  },
  {
    id: 'symbol-performance',
    title: 'P&L by Symbol',
    description: 'Top stocks/symbols ranked by net profit and loss.',
    defaultSpan: 1,
    defaultVisible: false,
  },
  {
    id: 'direction-stats',
    title: 'Long vs Short',
    description: 'Performance comparison between long and short trades.',
    defaultSpan: 1,
    defaultVisible: false,
  },
  {
    id: 'emotion-stats',
    title: 'Emotions & Psychology',
    description: 'How your emotional state impacts win rate and P&L.',
    defaultSpan: 1,
    defaultVisible: false,
  },
  {
    id: 'recent-trades',
    title: 'Recent Trades',
    description: 'Quick list of your latest logged trades and open positions.',
    defaultSpan: 2,
    defaultVisible: true,
  },
  {
    id: 'trading-notes',
    title: 'Rules, Goals & Scratchpad',
    description: 'Pin your personal trading rules, daily loss limit, and session goals.',
    defaultSpan: 1,
    defaultVisible: false,
  },
  {
    id: 'live-market-pnl',
    title: 'Live Market & Stock P&L',
    description: 'Current market price (CMP), unrealized P&L per stock, and AI market review.',
    defaultSpan: 2,
    defaultVisible: true,
  },
];

export const WIDGET_SPAN_OPTIONS = [
  { value: 1, label: '1/3', title: '1/3 width (2 of 6 cols)' },
  { value: 1.5, label: '1/2', title: 'Half width (3 of 6 cols)' },
  { value: 2, label: '2/3', title: '2/3 width (4 of 6 cols)' },
  { value: 3, label: 'Full', title: 'Full width' },
];

export const WIDGET_HEIGHT_OPTIONS = [
  { value: null, label: 'Auto' },
  { value: 260, label: 'S' },
  { value: 380, label: 'M' },
  { value: 520, label: 'L' },
];

export const MIN_WIDGET_HEIGHT = 180;
export const MAX_WIDGET_HEIGHT = 960;

export function normalizeWidgetSpan(span) {
  const n = Number(span);
  if ([1, 1.5, 2, 3].includes(n)) return n;
  return 1;
}

export function normalizeWidgetHeight(height) {
  if (height === null || height === undefined || height === '' || height === 'auto') {
    return null;
  }
  const n = Math.round(Number(height));
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.max(MIN_WIDGET_HEIGHT, Math.min(MAX_WIDGET_HEIGHT, n));
}

export function widgetSpanClass(span) {
  const s = normalizeWidgetSpan(span);
  if (s === 1.5) return 'span-half';
  if (s === 2) return 'span-2';
  if (s === 3) return 'span-3';
  return 'span-1';
}

export const WIDGET_META_BY_ID = Object.fromEntries(WIDGET_CATALOG.map((w) => [w.id, w]));

export const WIDGET_CHART_OPTIONS = {
  'open-trades-pnl': ['table', 'bar', 'pie'],
  'equity-curve': ['area', 'line', 'bar'],
  'pnl-bars': ['bar', 'line', 'area', 'pie'],
  'win-loss-breakdown': ['pie', 'bar'],
  'capital-allocation': ['pie', 'bar', 'line'],
  'risk-reward-analysis': ['bar', 'line', 'area', 'pie'],
  'setup-performance': ['bar', 'pie'],
  'symbol-performance': ['bar', 'pie'],
  'emotion-stats': ['bar', 'pie'],
  'live-market-pnl': ['table', 'bar', 'pie'],
};

export const CHART_TYPE_LABELS = {
  table: 'Table',
  area: 'Area',
  line: 'Line',
  bar: 'Bar',
  pie: 'Pie',
};

export const KPI_CATALOG = [
  { id: 'net_pnl', label: 'Net Profit / Loss (Closed)', defaultOn: true },
  { id: 'open_pnl', label: 'Open Trades Net P&L', defaultOn: true },
  { id: 'win_rate', label: 'Win Rate', defaultOn: true },
  { id: 'trade_counts', label: 'Closed / Open Trades', defaultOn: true },
  { id: 'max_drawn_profit', label: 'Max Drawn Profit', defaultOn: true },
  { id: 'max_drawdown', label: 'Max Drawdown', defaultOn: true },
  { id: 'expectancy', label: 'Expectancy / Trade', defaultOn: false },
  { id: 'gross_pnl', label: 'Gross Profit / Loss', defaultOn: false },
  { id: 'best_worst', label: 'Best / Worst Trade', defaultOn: false },
  { id: 'streak', label: 'Current & Best Streak', defaultOn: false },
];

export const LAYOUT_PRESETS = {
  balanced: {
    label: 'Balanced Overview',
    widgets: [
      { id: 'kpi-summary', visible: true, span: 3 },
      { id: 'open-trades-pnl', visible: true, span: 2 },
      { id: 'capital-allocation', visible: true, span: 1 },
      { id: 'equity-curve', visible: true, span: 2 },
      { id: 'win-loss-breakdown', visible: true, span: 1 },
      { id: 'live-market-pnl', visible: true, span: 2 },
      { id: 'market-status', visible: true, span: 1 },
      { id: 'risk-reward-analysis', visible: true, span: 2 },
      { id: 'setup-performance', visible: true, span: 1 },
      { id: 'pnl-bars', visible: true, span: 2 },
      { id: 'pnl-calendar', visible: true, span: 1 },
      { id: 'recent-trades', visible: true, span: 3 },
      { id: 'symbol-performance', visible: false, span: 1 },
      { id: 'direction-stats', visible: false, span: 1 },
      { id: 'emotion-stats', visible: false, span: 1 },
      { id: 'trading-notes', visible: false, span: 1 },
    ],
  },
  pnl: {
    label: 'P&L & Capital Focus',
    widgets: [
      { id: 'kpi-summary', visible: true, span: 3 },
      { id: 'open-trades-pnl', visible: true, span: 2 },
      { id: 'capital-allocation', visible: true, span: 1 },
      { id: 'equity-curve', visible: true, span: 2 },
      { id: 'win-loss-breakdown', visible: true, span: 1 },
      { id: 'risk-reward-analysis', visible: true, span: 2 },
      { id: 'symbol-performance', visible: true, span: 1 },
      { id: 'pnl-bars', visible: true, span: 2 },
      { id: 'setup-performance', visible: true, span: 1 },
      { id: 'pnl-calendar', visible: true, span: 2 },
      { id: 'direction-stats', visible: true, span: 1 },
      { id: 'emotion-stats', visible: true, span: 1 },
      { id: 'market-status', visible: true, span: 1 },
      { id: 'recent-trades', visible: false, span: 2 },
      { id: 'trading-notes', visible: false, span: 1 },
    ],
  },
  coach: {
    label: 'AI Coach & Review',
    widgets: [
      { id: 'kpi-summary', visible: true, span: 3 },
      { id: 'open-trades-pnl', visible: true, span: 2 },
      { id: 'trading-notes', visible: true, span: 1 },
      { id: 'equity-curve', visible: true, span: 2 },
      { id: 'emotion-stats', visible: true, span: 1 },
      { id: 'setup-performance', visible: true, span: 1 },
      { id: 'recent-trades', visible: true, span: 2 },
      { id: 'capital-allocation', visible: false, span: 1 },
      { id: 'risk-reward-analysis', visible: false, span: 2 },
      { id: 'pnl-bars', visible: false, span: 2 },
      { id: 'win-loss-breakdown', visible: false, span: 1 },
      { id: 'pnl-calendar', visible: false, span: 2 },
      { id: 'market-status', visible: false, span: 1 },
      { id: 'symbol-performance', visible: false, span: 1 },
      { id: 'direction-stats', visible: false, span: 1 },
    ],
  },
  minimal: {
    label: 'Minimalist',
    widgets: [
      { id: 'kpi-summary', visible: true, span: 3 },
      { id: 'open-trades-pnl', visible: true, span: 1 },
      { id: 'equity-curve', visible: true, span: 2 },
      { id: 'recent-trades', visible: true, span: 3 },
      { id: 'capital-allocation', visible: false, span: 1 },
      { id: 'risk-reward-analysis', visible: false, span: 2 },
      { id: 'pnl-bars', visible: false, span: 2 },
      { id: 'win-loss-breakdown', visible: false, span: 1 },
      { id: 'pnl-calendar', visible: false, span: 2 },
      { id: 'market-status', visible: false, span: 1 },
      { id: 'setup-performance', visible: false, span: 1 },
      { id: 'symbol-performance', visible: false, span: 1 },
      { id: 'direction-stats', visible: false, span: 1 },
      { id: 'emotion-stats', visible: false, span: 1 },
      { id: 'trading-notes', visible: false, span: 1 },
    ],
  },
};

export function getDefaultConfig() {
  return {
    version: 4,
    widgets: LAYOUT_PRESETS.balanced.widgets.map((w) => ({ ...w })),
    enabledKpis: KPI_CATALOG.filter((k) => k.defaultOn).map((k) => k.id),
    chartTypes: {
      'open-trades-pnl': 'table',
      'equity-curve': 'area',
      'pnl-bars': 'bar',
      'win-loss-breakdown': 'pie',
      'capital-allocation': 'pie',
      'risk-reward-analysis': 'bar',
      'setup-performance': 'bar',
      'symbol-performance': 'bar',
      'emotion-stats': 'bar',
      'live-market-pnl': 'table',
    },
    currency: '₹',
    theme: 'auto',
    accent: 'blue',
    density: 'comfortable',
  };
}

export function loadDashboardConfig() {
  const def = getDefaultConfig();
  const parsed = readJson(DASHBOARD_STORAGE_KEY, null);
  if (!parsed) return def;

  const knownIds = new Set(WIDGET_CATALOG.map((w) => w.id));
  const savedWidgets = Array.isArray(parsed.widgets)
    ? parsed.widgets.filter((w) => w && knownIds.has(w.id))
    : [];
  const savedMap = new Map(savedWidgets.map((w) => [w.id, w]));
  let mergedWidgets = [
    ...savedWidgets.map((w) => ({
      id: w.id,
      visible: Boolean(w.visible),
      span: normalizeWidgetSpan(w.span),
      height: normalizeWidgetHeight(w.height),
    })),
    ...def.widgets
      .filter((w) => !savedMap.has(w.id))
      .map((w) => ({ ...w, height: normalizeWidgetHeight(w.height) })),
  ];
  if (Number(parsed.version || 2) < 4 && !savedMap.has('open-trades-pnl')) {
    const withoutNew = mergedWidgets.filter((w) => w.id !== 'open-trades-pnl');
    const kpiIdx = withoutNew.findIndex((w) => w.id === 'kpi-summary');
    const newWidget = { id: 'open-trades-pnl', visible: true, span: 2 };
    mergedWidgets =
      kpiIdx >= 0
        ? [...withoutNew.slice(0, kpiIdx + 1), newWidget, ...withoutNew.slice(kpiIdx + 1)]
        : [newWidget, ...withoutNew];
  }
  const knownKpiIds = new Set(KPI_CATALOG.map((k) => k.id));
  const rawKpis = Array.isArray(parsed.enabledKpis) ? parsed.enabledKpis : [];
  const hadRemovedDefaults =
    rawKpis.includes('profit_factor') || rawKpis.includes('avg_win_loss');
  let migratedKpis = rawKpis.filter((id) => knownKpiIds.has(id));
  if (hadRemovedDefaults && !migratedKpis.includes('max_drawn_profit')) {
    migratedKpis = [...migratedKpis, 'max_drawn_profit'];
  }
  if (Number(parsed.version || 2) < 3 && !migratedKpis.includes('open_pnl')) {
    const netIdx = migratedKpis.indexOf('net_pnl');
    if (netIdx >= 0) {
      migratedKpis = [
        ...migratedKpis.slice(0, netIdx + 1),
        'open_pnl',
        ...migratedKpis.slice(netIdx + 1),
      ];
    } else {
      migratedKpis = ['open_pnl', ...migratedKpis];
    }
  }

  return {
    ...def,
    ...parsed,
    version: 4,
    widgets: mergedWidgets,
    chartTypes: { ...def.chartTypes, ...(parsed.chartTypes || {}) },
    enabledKpis: migratedKpis.length ? migratedKpis : def.enabledKpis,
  };
}

export function saveDashboardConfig(config) {
  writeJson(DASHBOARD_STORAGE_KEY, config);
}

export function applyThemeConfig(config) {
  const root = document.documentElement;
  if (config.theme === 'light' || config.theme === 'dark') {
    root.setAttribute('data-theme', config.theme);
  } else {
    root.removeAttribute('data-theme');
  }
  const accent = ACCENTS.find((a) => a.id === config.accent) || ACCENTS[0];
  root.style.setProperty('--accent-light', accent.light);
  root.style.setProperty('--accent-dark', accent.dark);
}

export function toggleWidgetInConfig(prev, id) {
  return {
    ...prev,
    widgets: prev.widgets.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w)),
  };
}

export function setWidgetSpanInConfig(prev, id, span) {
  const nextSpan = normalizeWidgetSpan(span);
  return {
    ...prev,
    widgets: prev.widgets.map((w) => (w.id === id ? { ...w, span: nextSpan } : w)),
  };
}

export function setWidgetHeightInConfig(prev, id, height) {
  const nextHeight = normalizeWidgetHeight(height);
  return {
    ...prev,
    widgets: prev.widgets.map((w) => (w.id === id ? { ...w, height: nextHeight } : w)),
  };
}

export function setWidgetChartTypeInConfig(prev, id, chartType) {
  return {
    ...prev,
    chartTypes: {
      ...(prev.chartTypes || {}),
      [id]: chartType,
    },
  };
}

export function hideWidgetInConfig(prev, id) {
  return {
    ...prev,
    widgets: prev.widgets.map((w) => (w.id === id ? { ...w, visible: false } : w)),
  };
}

export function moveWidgetInConfig(prev, index, delta) {
  const target = index + delta;
  if (target < 0 || target >= prev.widgets.length) return prev;
  const next = [...prev.widgets];
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item);
  return { ...prev, widgets: next };
}

export function moveVisibleWidgetInConfig(prev, id, delta) {
  const visibleIds = prev.widgets.filter((w) => w.visible).map((w) => w.id);
  const visIdx = visibleIds.indexOf(id);
  const targetId = visibleIds[visIdx + delta];
  if (!targetId) return prev;
  const a = prev.widgets.findIndex((w) => w.id === id);
  const b = prev.widgets.findIndex((w) => w.id === targetId);
  const next = [...prev.widgets];
  const [item] = next.splice(a, 1);
  next.splice(b, 0, item);
  return { ...prev, widgets: next };
}

export function reorderWidgetsById(prev, dragId, targetId) {
  const fromIdx = prev.widgets.findIndex((w) => w.id === dragId);
  const toIdx = prev.widgets.findIndex((w) => w.id === targetId);
  if (fromIdx === -1 || toIdx === -1) return prev;
  const next = [...prev.widgets];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return { ...prev, widgets: next };
}

export function applyPresetToConfig(prev, presetKey) {
  const preset = LAYOUT_PRESETS[presetKey];
  if (!preset) return prev;
  return {
    ...prev,
    widgets: preset.widgets.map((w) => ({ ...w })),
  };
}

export function toggleKpiInConfig(prev, kpiId) {
  const exists = prev.enabledKpis.includes(kpiId);
  if (exists && prev.enabledKpis.length <= 1) return prev;
  const next = exists
    ? prev.enabledKpis.filter((id) => id !== kpiId)
    : [...prev.enabledKpis, kpiId];
  return { ...prev, enabledKpis: next };
}

export function loadTradingNotes() {
  return readJson(NOTES_STORAGE_KEY, {
    dailyGoal: '',
    maxDailyLoss: '',
    rules:
      '1. Stick to 1% risk per trade & 1:2 R:R.\n2. Respect NSE/BSE market hours (09:15–15:30 IST).\n3. Stop trading after max daily loss.',
  });
}

export function saveTradingNotes(notes) {
  return writeJson(NOTES_STORAGE_KEY, notes);
}

export const dashboardService = {
  getDashboard: (params = {}) => httpClient.get('/api/trades/dashboard' + buildQuery(params)),
};
