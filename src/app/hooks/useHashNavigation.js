import { useCallback, useEffect, useState } from 'react';
import { readJson, writeJson } from '../../shared';
import { VALID_VIEWS, VIEW_STORAGE_KEY } from '../config/navigation.js';

function parseViewFromHash() {
  if (typeof window === 'undefined') return null;
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  if (!raw) return null;
  const [name, idStr] = raw.split('/');
  if (!VALID_VIEWS.has(name)) return null;
  if ((name === 'detail' || name === 'edit') && !idStr) return null;
  const id = idStr ? Number(idStr) : undefined;
  return {
    name,
    id: Number.isFinite(id) ? id : idStr,
    origin: ['dashboard', 'list', 'capital', 'notes', 'market'].includes(name) ? name : 'list',
  };
}

function getInitialView() {
  const fromHash = parseViewFromHash();
  if (fromHash) return fromHash;
  const saved = readJson(VIEW_STORAGE_KEY, null);
  if (saved && VALID_VIEWS.has(saved.name)) {
    if ((saved.name !== 'detail' && saved.name !== 'edit') || saved.id) {
      return saved;
    }
  }
  return { name: 'dashboard', origin: 'dashboard' };
}

function getResetTokenFromUrl() {
  if (typeof window === 'undefined') return '';
  const hashMatch = window.location.hash.match(/^#\/?reset-password\/([^/?#]+)/);
  if (hashMatch?.[1]) return decodeURIComponent(hashMatch[1]);
  const params = new URLSearchParams(window.location.search);
  return params.get('reset_token') || '';
}

function viewToHash(v) {
  if (!v?.name) return '#dashboard';
  if ((v.name === 'detail' || v.name === 'edit') && v.id) {
    return `#${v.name}/${v.id}`;
  }
  return `#${v.name}`;
}

export function useHashNavigation({ onNavigate } = {}) {
  const [view, setView] = useState(getInitialView);
  const [resetToken, setResetToken] = useState(getResetTokenFromUrl);

  useEffect(() => {
    if (resetToken) return;
    writeJson(VIEW_STORAGE_KEY, view);
    const targetHash = viewToHash(view);
    if (typeof window !== 'undefined' && window.location.hash !== targetHash) {
      window.history.replaceState(null, '', targetHash);
    }
  }, [view, resetToken]);

  useEffect(() => {
    const onHashChange = () => {
      const rt = getResetTokenFromUrl();
      if (rt) {
        setResetToken(rt);
        return;
      }
      const parsed = parseViewFromHash();
      if (parsed) setView(parsed);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const go = useCallback(
    (name, id, origin) => {
      onNavigate?.();
      setView((prev) => ({
        name,
        id,
        origin:
          origin ??
          (['dashboard', 'list', 'capital', 'notes', 'market'].includes(name) ? name : prev.origin),
      }));
    },
    [onNavigate]
  );

  const clearResetTokenFromUrl = useCallback(() => {
    setResetToken('');
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('reset_token');
      url.hash = '#dashboard';
      window.history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
  }, []);

  const returnView = ['list', 'capital', 'market'].includes(view.origin) ? view.origin : 'dashboard';

  return {
    view,
    returnView,
    resetToken,
    go,
    clearResetTokenFromUrl,
  };
}
