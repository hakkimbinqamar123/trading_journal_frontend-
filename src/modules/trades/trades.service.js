import { buildQuery, httpClient } from '../../core/httpClient.js';
import { nowLocalInput } from '../../core/formatters.js';

export const EXCHANGES = ['NSE', 'BSE'];
export const SEGMENTS = ['Swing', 'Intraday', 'Delivery', 'F&O'];

export function createEmptyTradeForm() {
  return {
    exchange: 'NSE',
    symbol: '',
    segment: 'Swing',
    status: 'open',
    direction: 'long',
    timeframe: '',
    traded_at: nowLocalInput(),
    sell_at: '',
    entry_price: '',
    exit_price: '',
    stop_loss: '',
    take_profit: '',
    position_size: '',
    invested_amount: '',
    risk_amount: '',
    risk_reward_ratio: '',
    balance_amount: '',
    brokerage: '',
    pnl: '',
    setup: '',
    reason: '',
    outcome_notes: '',
    emotions: '',
  };
}

export function mapTradeToFormState(trade) {
  const next = createEmptyTradeForm();
  for (const k of Object.keys(next)) next[k] = trade[k] ?? '';
  next.exchange = trade.exchange || 'NSE';
  next.status = trade.result === 'open' ? 'open' : 'closed';
  next.traded_at = trade.traded_at.slice(0, 16).replace(' ', 'T');
  next.sell_at = trade.sell_at ? trade.sell_at.slice(0, 16).replace(' ', 'T') : '';
  return next;
}

export function buildTradeFormData(fields, file, extra = {}) {
  const fd = new FormData();
  Object.entries(fields).forEach(([k, v]) => fd.append(k, v ?? ''));
  Object.entries(extra).forEach(([k, v]) => {
    if (v !== undefined) fd.append(k, String(v));
  });
  if (file) fd.append('screenshot', file);
  return fd;
}

export function computeWinRate(overall) {
  if (!overall) return null;
  const closed = Number(overall.wins) + Number(overall.losses);
  return closed ? Math.round((Number(overall.wins) / closed) * 100) : null;
}

export const MANUAL_ONLY_FIELDS = new Set([
  'entry_price',
  'exit_price',
  'stop_loss',
  'take_profit',
  'position_size',
  'quantity',
]);

export function mergeExtractedIntoForm(current, extracted = {}) {
  const next = { ...current };
  for (const [k, val] of Object.entries(extracted)) {
    if (MANUAL_ONLY_FIELDS.has(k)) continue;
    if (k in next && (next[k] === '' || next[k] === null || next[k] === undefined) && val !== null && val !== undefined) {
      next[k] = String(val);
    }
  }
  return next;
}

export function validateManualTradeFields(f) {
  const isPos = (v) => v !== '' && v !== null && v !== undefined && Number.isFinite(Number(v)) && Number(v) > 0;
  if (!isPos(f.entry_price)) return 'Entry Price is mandatory and must be greater than 0.';
  if (!isPos(f.position_size)) return 'Quantity is mandatory and must be greater than 0.';
  if (f.status === 'closed' && !isPos(f.exit_price)) {
    return 'Exit Price is mandatory for closed trades and must be greater than 0.';
  }
  return null;
}

export function parseTrailingHistory(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function deriveTradeNumbers(f, capitalSummary = null, initialCapital = null) {
  const entry = f.entry_price !== '' ? Number(f.entry_price) : null;
  const exit = f.exit_price !== '' ? Number(f.exit_price) : null;
  const sl = f.stop_loss !== '' ? Number(f.stop_loss) : null;
  const tp = f.take_profit !== '' ? Number(f.take_profit) : null;
  const qty = f.position_size !== '' ? Number(f.position_size) : null;
  const brokerage = f.brokerage !== '' ? Number(f.brokerage) : 0;

  const invested =
    f.invested_amount !== ''
      ? Number(f.invested_amount)
      : entry && qty
      ? Math.round(entry * qty * 100) / 100
      : null;

  const risk =
    f.risk_amount !== ''
      ? Number(f.risk_amount)
      : entry && sl && qty
      ? Math.round(Math.abs(entry - sl) * qty * 100) / 100
      : null;

  let rr = f.risk_reward_ratio || null;
  if (!rr && entry && sl && tp && Math.abs(entry - sl) > 0) {
    rr = `1:${Math.round((Math.abs(tp - entry) / Math.abs(entry - sl)) * 100) / 100}`;
  }

  let estPnl = null;
  if (f.status === 'closed') {
    if (f.pnl !== '') {
      estPnl = Number(f.pnl);
    } else if (entry && exit && qty) {
      const diff = f.direction === 'short' ? entry - exit : exit - entry;
      estPnl = Math.round(diff * qty * 100) / 100;
    }
  }

  if (!rr && f.status === 'closed' && estPnl !== null && risk && risk > 0) {
    rr = `1:${Math.round((estPnl / risk) * 100) / 100}`;
  }

  const baseAvail =
    capitalSummary?.available_balance !== undefined
      ? Number(capitalSummary.available_balance)
      : initialCapital !== null
      ? Number(initialCapital)
      : null;

  let previewBalance = null;
  if (baseAvail !== null) {
    previewBalance =
      f.status === 'open'
        ? Math.round((baseAvail - (invested || 0)) * 100) / 100
        : Math.round((baseAvail + (estPnl || 0) - brokerage) * 100) / 100;
  }

  return { invested, risk, rr, estPnl, previewBalance };
}

export const tradesService = {
  list: (params = {}) => {
    const clean = typeof params === 'string' ? { result: params } : params;
    return httpClient.get('/api/trades' + buildQuery(clean));
  },
  get: (id) => httpClient.get(`/api/trades/${id}`),
  extractFromScreenshot: (file) => {
    const fd = new FormData();
    fd.append('screenshot', file);
    return httpClient.post('/api/trades/extract', fd);
  },
  create: (fields, file, { autoFill = false, runAi = false } = {}) =>
    httpClient.post('/api/trades', buildTradeFormData(fields, file, { auto_fill: autoFill, run_ai: runAi })),
  update: (id, fields, file, { autoFill = false, runAi = false } = {}) =>
    httpClient.put(`/api/trades/${id}`, buildTradeFormData(fields, file, { auto_fill: autoFill, run_ai: runAi })),
  remove: (id) => httpClient.del(`/api/trades/${id}`),
  analyze: (id) => httpClient.post(`/api/trades/${id}/analyze`),
  trailStopLoss: (id, payload) => httpClient.post(`/api/trades/${id}/trail-sl`, payload),
  closeTrade: (id, payload) => httpClient.post(`/api/trades/${id}/close`, payload),
  stats: () => httpClient.get('/api/trades/stats'),
  insights: () => httpClient.post('/api/trades/insights'),
  livePnl: ({ force = false } = {}) =>
    httpClient.get('/api/trades/live-pnl' + (force ? '?force=true' : '')),
  livePnlWithAi: () => httpClient.post('/api/trades/live-pnl/ai'),
};
