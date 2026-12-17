import { buildQuery, httpClient } from '../../../shared';

export const NOTE_CATEGORIES = [
  'Strategy',
  'Stock Research',
  'Market Outlook',
  'Psychology',
  'Rules',
  'General',
];

export const HIGHLIGHT_TONES = [
  { value: 'accent', label: 'Key Insight' },
  { value: 'win', label: 'Bullish / Win' },
  { value: 'warn', label: 'Rule / Watch' },
  { value: 'loss', label: 'Risk / Caution' },
];

export const MAX_NOTE_IMAGES = 5;

export function createBlockId() {
  return `blk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createNoteBlock(type = 'paragraph', overrides = {}) {
  const id = createBlockId();
  if (type === 'points') {
    return { id, type: 'points', title: '', items: [''], ...overrides };
  }
  if (type === 'highlight') {
    return { id, type: 'highlight', tone: 'accent', title: '', text: '', ...overrides };
  }
  if (type === 'heading') {
    return { id, type: 'heading', text: '', ...overrides };
  }
  return { id, type: 'paragraph', text: '', ...overrides };
}

export function createEmptyNote() {
  return {
    id: null,
    headline: '',
    category: 'General',
    pinned: false,
    ai_summary: '',
    blocks: [createNoteBlock('paragraph')],
    screenshots: [],
  };
}

export function buildNoteFormData(note, newFiles = [], existingScreenshots = null, extra = {}) {
  const fd = new FormData();
  fd.append('headline', note.headline ?? '');
  fd.append('category', note.category ?? '');
  fd.append('pinned', note.pinned ? 'true' : 'false');
  if (note.ai_notes !== undefined) {
    fd.append('ai_notes', note.ai_notes ? JSON.stringify(note.ai_notes) : '');
  } else {
    fd.append('ai_summary', note.ai_summary ?? '');
  }
  fd.append('blocks', JSON.stringify(note.blocks || []));
  if (Array.isArray(existingScreenshots)) {
    fd.append('existing_screenshots', JSON.stringify(existingScreenshots));
  }
  Object.entries(extra).forEach(([k, v]) => {
    if (v !== undefined && v !== null) fd.append(k, String(v));
  });
  (Array.isArray(newFiles) ? newFiles : []).slice(0, MAX_NOTE_IMAGES).forEach((f) => {
    fd.append('screenshots', f);
  });
  return fd;
}

export function markdownToNoteBlocks(markdown = '') {
  const lines = String(markdown || '').split(/\r?\n/);
  const blocks = [];
  let paraBuf = [];
  let listBuf = [];
  let quoteBuf = [];

  const flushPara = () => {
    if (!paraBuf.length) return;
    const text = paraBuf.join(' ').trim();
    if (text) blocks.push(createNoteBlock('paragraph', { text }));
    paraBuf = [];
  };
  const flushList = () => {
    if (!listBuf.length) return;
    blocks.push(createNoteBlock('points', { items: [...listBuf] }));
    listBuf = [];
  };
  const flushQuote = () => {
    if (!quoteBuf.length) return;
    blocks.push(createNoteBlock('highlight', { tone: 'accent', title: 'Highlight', text: quoteBuf.join(' ') }));
    quoteBuf = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushPara();
      flushList();
      flushQuote();
      continue;
    }
    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      flushPara();
      flushList();
      flushQuote();
      blocks.push(createNoteBlock('heading', { text: headingMatch[1].replace(/\*\*/g, '').trim() }));
      continue;
    }
    const listMatch = line.match(/^(?:[-*•]|\d+[.)])\s+(.+)$/);
    if (listMatch) {
      flushPara();
      flushQuote();
      listBuf.push(listMatch[1].replace(/\*\*/g, '').trim());
      continue;
    }
    const quoteMatch = line.match(/^>\s*(.+)$/);
    if (quoteMatch) {
      flushPara();
      flushList();
      quoteBuf.push(quoteMatch[1].replace(/\*\*/g, '').trim());
      continue;
    }
    flushList();
    flushQuote();
    paraBuf.push(line.replace(/\*\*/g, ''));
  }

  flushPara();
  flushList();
  flushQuote();
  return blocks.length ? blocks : [createNoteBlock('paragraph', { text: String(markdown || '').trim() })];
}

const NOTES_CACHE_TTL_MS = 20_000;
const notesCache = new Map();

export function invalidateNotesCache() {
  notesCache.clear();
}

function notifyNotesUpdated(detail = {}) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('journal-notes-updated', { detail }));
  }
}

export const notesService = {
  list: async ({ search = '', category = '', force = false } = {}) => {
    const qs = buildQuery({ search, category });
    if (!force) {
      const hit = notesCache.get(qs);
      if (hit && Date.now() - hit.ts < NOTES_CACHE_TTL_MS) {
        return hit.data;
      }
    }
    const res = await httpClient.get('/api/notes' + qs);
    notesCache.set(qs, { data: res, ts: Date.now() });
    return res;
  },

  get: (id) => httpClient.get(`/api/notes/${id}`),

  create: async (note, newFiles = []) => {
    const res = await httpClient.post('/api/notes', buildNoteFormData(note, newFiles));
    invalidateNotesCache();
    notifyNotesUpdated({ note: res, action: 'create' });
    return res;
  },

  update: async (id, note, newFiles = [], existingScreenshots = []) => {
    const res = await httpClient.put(
      `/api/notes/${id}`,
      buildNoteFormData(note, newFiles, existingScreenshots)
    );
    invalidateNotesCache();
    notifyNotesUpdated({ note: res, action: 'update' });
    return res;
  },

  remove: async (id) => {
    await httpClient.del(`/api/notes/${id}`);
    invalidateNotesCache();
    notifyNotesUpdated({ id, action: 'delete' });
  },

  generateAndSaveAiNotes: async (id, payload = {}) => {
    const res = await httpClient.post(`/api/notes/${id}/ai-notes`, payload);
    invalidateNotesCache();
    notifyNotesUpdated({ note: res, action: 'ai-notes' });
    return res;
  },

  aiAssist: ({ action, note, prompt, newFiles = [], existingScreenshots = [] }) => {
    const fd = buildNoteFormData(note, newFiles, existingScreenshots, {
      action,
      prompt: prompt || '',
      note_id: note.id || '',
    });
    return httpClient.post('/api/notes/ai-assist', fd);
  },
};
