export const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: 'grid' },
  { id: 'list', label: 'Trades', icon: 'list' },
  { id: 'new', label: 'Log Trade', icon: 'plus' },
  { id: 'capital', label: 'Capital & Risk', icon: 'shield' },
  { id: 'notes', label: 'Notes & AI', icon: 'note' },
  { id: 'market', label: 'NSE / BSE & IST', icon: 'clock' },
];

export const VIEW_STORAGE_KEY = 'trading_journal_active_view_v1';
export const VALID_VIEWS = new Set(['dashboard', 'list', 'new', 'capital', 'notes', 'market', 'detail', 'edit']);
