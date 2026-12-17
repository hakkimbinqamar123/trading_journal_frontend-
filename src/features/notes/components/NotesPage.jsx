import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { imageUrl } from '../../../shared';
import {
  TARGET_MAX_IMAGE_KB,
  compressImageToLowKb,
  formatFileSize,
} from '../../../shared/utils/imageCompress.js';
import {
  HIGHLIGHT_TONES,
  MAX_NOTE_IMAGES,
  NOTE_CATEGORIES,
  createBlockId,
  createEmptyNote,
  createNoteBlock,
  notesService,
} from '../services/notesService.js';

function previewTextFromNote(note) {
  for (const b of note.blocks || []) {
    if (b.type === 'points' && b.items?.length) return b.items[0];
    if (b.text) return b.text;
  }
  return note.ai_summary || '';
}

const NoteBlockView = memo(function NoteBlockView({ block }) {
  if (block.type === 'heading') {
    return <h3 className="note-view-heading">{block.text}</h3>;
  }
  if (block.type === 'points') {
    return (
      <div className="note-view-points">
        {block.title && <div className="note-view-points-title">{block.title}</div>}
        <ul>
          {(block.items || []).map((item, idx) => (
            <li key={idx}>{item}</li>
          ))}
        </ul>
      </div>
    );
  }
  if (block.type === 'highlight') {
    const tone = block.tone || 'accent';
    return (
      <div className={`note-highlight-box tone-${tone}`}>
        {block.title && <strong>{block.title}</strong>}
        {block.text && <p>{block.text}</p>}
      </div>
    );
  }
  return <p className="note-view-para">{block.text}</p>;
});

const NotesPage = memo(function NotesPage({ initialNoteId = null }) {
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [headlineSearch, setHeadlineSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');

  const [selectedId, setSelectedId] = useState(initialNoteId);
  const [mode, setMode] = useState(initialNoteId ? 'view' : 'edit'); // 'view' | 'edit'
  const [draft, setDraft] = useState(createEmptyNote);
  const [images, setImages] = useState([]);
  const [compressingCount, setCompressingCount] = useState(0);

  const [aiActionPrompt, setAiActionPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState('');
  const [aiGeneratingId, setAiGeneratingId] = useState(null);
  const [autoAiOnSave, setAutoAiOnSave] = useState(true);
  const [aiSuggestion, setAiSuggestion] = useState(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const imagesRef = useRef([]);
  imagesRef.current = images;
  const hasNotesRef = useRef(false);
  hasNotesRef.current = notes.length > 0;

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(headlineSearch.trim()), 180);
    return () => clearTimeout(t);
  }, [headlineSearch]);

  const cleanupNewImageUrls = useCallback((list) => {
    (list || []).forEach((img) => {
      if (img.isObjectUrl && img.url) URL.revokeObjectURL(img.url);
    });
  }, []);

  useEffect(() => () => cleanupNewImageUrls(imagesRef.current), [cleanupNewImageUrls]);

  const loadDraftFromNote = useCallback(
    (note) => {
      cleanupNewImageUrls(imagesRef.current);
      setDraft({
        id: note.id,
        headline: note.headline || '',
        category: note.category || 'General',
        pinned: Boolean(note.pinned),
        ai_summary: note.ai_summary || '',
        ai_notes: note.ai_notes || undefined,
        blocks:
          Array.isArray(note.blocks) && note.blocks.length
            ? note.blocks.map((b) => ({ ...b, id: b.id || createBlockId() }))
            : [createNoteBlock('paragraph')],
        screenshots: note.screenshots || [],
      });
      setImages(
        (note.screenshots || []).map((name) => ({
          key: `existing-${name}`,
          existingName: name,
          url: imageUrl(name),
        }))
      );
      setAiSuggestion(null);
      setError('');
    },
    [cleanupNewImageUrls]
  );

  const fetchNotes = useCallback(
    async ({ force = false, autoSelectFirst = false } = {}) => {
      if (!hasNotesRef.current) setLoading(true);
      setError('');
      try {
        const list = await notesService.list({
          search: debouncedSearch,
          category: categoryFilter,
          force,
        });
        setNotes(list);
        if (autoSelectFirst && list.length && !selectedId) {
          setSelectedId(list[0].id);
          loadDraftFromNote(list[0]);
          setMode('view');
        }
      } catch (e) {
        setError(e.message || 'Failed to load notes.');
      } finally {
        setLoading(false);
      }
    },
    [debouncedSearch, categoryFilter, selectedId, loadDraftFromNote]
  );

  useEffect(() => {
    fetchNotes({ autoSelectFirst: true });
  }, [debouncedSearch, categoryFilter]);

  useEffect(() => {
    const onExternalNotesUpdate = () => {
      fetchNotes({ force: true });
    };
    window.addEventListener('journal-notes-updated', onExternalNotesUpdate);
    return () => window.removeEventListener('journal-notes-updated', onExternalNotesUpdate);
  }, [fetchNotes]);

  useEffect(() => {
    if (initialNoteId && notes.length) {
      const found = notes.find((n) => n.id === Number(initialNoteId));
      if (found) {
        setSelectedId(found.id);
        loadDraftFromNote(found);
        setMode('view');
      }
    }
  }, [initialNoteId, notes, loadDraftFromNote]);

  const startNewNote = useCallback(() => {
    cleanupNewImageUrls(imagesRef.current);
    setSelectedId(null);
    setDraft(createEmptyNote());
    setImages([]);
    setAiSuggestion(null);
    setError('');
    setNotice('');
    setMode('edit');
  }, [cleanupNewImageUrls]);

  const selectNote = useCallback(
    (note) => {
      setSelectedId(note.id);
      loadDraftFromNote(note);
      setNotice('');
      setMode('view');
    },
    [loadDraftFromNote]
  );

  const addImageFiles = useCallback(async (rawList) => {
    const incoming = [...(rawList || [])].filter((item) => item && item.type?.startsWith('image/'));
    if (!incoming.length) return;
    const remaining = MAX_NOTE_IMAGES - imagesRef.current.length;
    if (remaining <= 0) {
      setError(`Maximum ${MAX_NOTE_IMAGES} screenshots allowed per note.`);
      return;
    }
    const batch = incoming.slice(0, remaining);
    setError('');
    setCompressingCount((c) => c + batch.length);
    try {
      const compressed = await Promise.all(
        batch.map(async (rawFile) => {
          const { file, originalBytes, compressedBytes } = await compressImageToLowKb(rawFile, {
            targetKb: TARGET_MAX_IMAGE_KB,
          });
          return {
            key: `note-img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            file,
            url: URL.createObjectURL(file),
            isObjectUrl: true,
            originalBytes,
            compressedBytes,
          };
        })
      );
      setImages((prev) => {
        const room = Math.max(0, MAX_NOTE_IMAGES - prev.length);
        const accepted = compressed.slice(0, room);
        compressed.slice(room).forEach((item) => {
          if (item.isObjectUrl && item.url) URL.revokeObjectURL(item.url);
        });
        return [...prev, ...accepted];
      });
    } catch (e) {
      setError(e.message || 'Image compression failed.');
    } finally {
      setCompressingCount((c) => Math.max(0, c - batch.length));
    }
  }, []);

  useEffect(() => {
    if (mode !== 'edit') return undefined;
    const onPaste = (e) => {
      const items = [...(e.clipboardData?.items || [])].filter((i) => i.type.startsWith('image/'));
      if (!items.length) return;
      const files = items
        .map((it, i) => {
          const blob = it.getAsFile();
          return blob ? new File([blob], `note-paste-${Date.now()}-${i + 1}.png`, { type: blob.type }) : null;
        })
        .filter(Boolean);
      if (files.length) addImageFiles(files);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [mode, addImageFiles]);

  const removeImage = useCallback((key) => {
    setImages((prev) => {
      const target = prev.find((img) => img.key === key);
      if (target?.isObjectUrl && target.url) URL.revokeObjectURL(target.url);
      return prev.filter((img) => img.key !== key);
    });
  }, []);

  const addBlock = useCallback((type) => {
    setDraft((prev) => ({
      ...prev,
      blocks: [...(prev.blocks || []), createNoteBlock(type)],
    }));
  }, []);

  const updateBlock = useCallback((id, patch) => {
    setDraft((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    }));
  }, []);

  const moveBlock = useCallback((idx, delta) => {
    setDraft((prev) => {
      const target = idx + delta;
      if (target < 0 || target >= prev.blocks.length) return prev;
      const next = [...prev.blocks];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return { ...prev, blocks: next };
    });
  }, []);

  const removeBlock = useCallback((id) => {
    setDraft((prev) => ({
      ...prev,
      blocks: prev.blocks.filter((b) => b.id !== id),
    }));
  }, []);

  const updatePointItem = useCallback((blockId, itemIdx, value) => {
    setDraft((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) => {
        if (b.id !== blockId) return b;
        const items = [...(b.items || [])];
        items[itemIdx] = value;
        return { ...b, items };
      }),
    }));
  }, []);

  const addPointItem = useCallback((blockId) => {
    setDraft((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) =>
        b.id === blockId ? { ...b, items: [...(b.items || []), ''] } : b
      ),
    }));
  }, []);

  const removePointItem = useCallback((blockId, itemIdx) => {
    setDraft((prev) => ({
      ...prev,
      blocks: prev.blocks.map((b) => {
        if (b.id !== blockId) return b;
        const items = (b.items || []).filter((_, i) => i !== itemIdx);
        return { ...b, items: items.length ? items : [''] };
      }),
    }));
  }, []);

  const runAiAssist = useCallback(
    async (action) => {
      if (action === 'read_screenshots' && images.length === 0) {
        setError('Attach at least one screenshot first so AI can inspect it.');
        return;
      }
      setAiBusy(action);
      setError('');
      try {
        const newFiles = images.filter((i) => i.file).map((i) => i.file);
        const existingScreenshots = images.filter((i) => i.existingName).map((i) => i.existingName);
        const res = await notesService.aiAssist({
          action,
          note: draft,
          prompt: aiActionPrompt,
          newFiles,
          existingScreenshots,
        });
        setAiSuggestion(res);
      } catch (e) {
        setError(e.message || 'AI assistance failed.');
      } finally {
        setAiBusy('');
      }
    },
    [images, draft, aiActionPrompt]
  );

  const applyAiSuggestion = useCallback(
    (append = false) => {
      if (!aiSuggestion) return;
      const incomingBlocks = (aiSuggestion.blocks || []).map((b) => ({
        ...b,
        id: createBlockId(),
      }));
      setDraft((prev) => ({
        ...prev,
        headline: prev.headline.trim() ? prev.headline : aiSuggestion.headline || prev.headline,
        ai_summary: aiSuggestion.summary || prev.ai_summary,
        blocks: append
          ? [...(prev.blocks || []).filter((b) => b.text || b.items?.some(Boolean)), ...incomingBlocks]
          : incomingBlocks.length
          ? incomingBlocks
          : prev.blocks,
      }));
      setAiSuggestion(null);
      setNotice('Applied AI note structure. Review and click Save note.');
    },
    [aiSuggestion]
  );

  const generateAiNotesForSaved = useCallback(
    async (noteId) => {
      if (!noteId) return;
      setAiGeneratingId(noteId);
      setError('');
      try {
        const updated = await notesService.generateAndSaveAiNotes(noteId);
        setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
        if (selectedId === updated.id || draft.id === updated.id) {
          loadDraftFromNote(updated);
        }
        setNotice('AI generated notes added below!');
      } catch (err) {
        setError(err.message || 'Failed to generate AI notes.');
      } finally {
        setAiGeneratingId(null);
      }
    },
    [selectedId, draft.id, loadDraftFromNote]
  );

  const mergeAiNotesIntoNote = useCallback(
    async (note) => {
      const aiBlocks = note?.ai_notes?.blocks || [];
      if (!aiBlocks.length) return;
      setSaving(true);
      setError('');
      try {
        const mergedBlocks = [
          ...(note.blocks || []),
          ...aiBlocks.map((b) => ({ ...b, id: createBlockId() })),
        ];
        const updated = await notesService.update(
          note.id,
          { ...note, blocks: mergedBlocks },
          [],
          note.screenshots || []
        );
        loadDraftFromNote(updated);
        setNotes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
        setNotice('AI blocks merged into your note!');
      } catch (err) {
        setError(err.message || 'Failed to merge AI blocks.');
      } finally {
        setSaving(false);
      }
    },
    [loadDraftFromNote]
  );

  const saveNote = useCallback(
    async (e) => {
      e.preventDefault();
      if (compressingCount > 0) {
        setError('Please wait for screenshot compression to finish.');
        return;
      }
      if (!draft.headline.trim()) {
        setError('Please enter a headline for this note.');
        return;
      }
      setSaving(true);
      setError('');
      setNotice('');
      try {
        const newFiles = images.filter((i) => i.file).map((i) => i.file);
        const existingScreenshots = images.filter((i) => i.existingName).map((i) => i.existingName);
        const saved = draft.id
          ? await notesService.update(draft.id, draft, newFiles, existingScreenshots)
          : await notesService.create(draft, newFiles);
        setSelectedId(saved.id);
        loadDraftFromNote(saved);
        setMode('view');
        setNotice(autoAiOnSave ? 'Note saved! Generating AI notes…' : 'Note saved!');
        await fetchNotes({ force: true });
        if (autoAiOnSave) {
          generateAiNotesForSaved(saved.id);
        }
      } catch (err) {
        setError(err.message || 'Failed to save note.');
      } finally {
        setSaving(false);
      }
    },
    [compressingCount, draft, images, loadDraftFromNote, fetchNotes, autoAiOnSave, generateAiNotesForSaved]
  );

  const deleteSelectedNote = useCallback(async () => {
    if (!draft.id) return;
    if (!window.confirm(`Delete "${draft.headline}"?`)) return;
    setSaving(true);
    setError('');
    try {
      await notesService.remove(draft.id);
      setNotice('Note deleted.');
      startNewNote();
      await fetchNotes({ force: true });
    } catch (err) {
      setError(err.message || 'Failed to delete note.');
    } finally {
      setSaving(false);
    }
  }, [draft.id, draft.headline, startNewNote, fetchNotes]);

  const activeNote = useMemo(
    () => notes.find((n) => n.id === selectedId) || null,
    [notes, selectedId]
  );

  return (
    <div className="notes-page">
      <div className="dash-toolbar">
        <div>
          <h1 style={{ marginBottom: '2px' }}>Notes &amp; AI Research</h1>
          <p className="muted small-txt" style={{ margin: 0 }}>
            Write structured trading notes with headlines, paragraphs, bullet points, highlights, compressed screenshots, and AI assistance.
          </p>
        </div>
        <div className="dash-actions">
          <button type="button" className="btn primary" onClick={startNewNote}>
            + New Note
          </button>
        </div>
      </div>

      <div className="notes-layout">
        <aside className="notes-list-pane panel" aria-label="Notes list and headline search">
          <div className="notes-search-box">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" className="muted" style={{ flex: 'none' }}>
              <circle cx="11" cy="11" r="7" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="search"
              className="topbar-search-input"
              value={headlineSearch}
              onChange={(e) => setHeadlineSearch(e.target.value)}
              placeholder="Search by headline…"
              aria-label="Search notes by headline"
            />
            {headlineSearch && (
              <button
                type="button"
                className="link-sm"
                onClick={() => setHeadlineSearch('')}
                aria-label="Clear headline search"
              >
                ✕
              </button>
            )}
          </div>

          <div className="notes-cat-pills">
            {['All', ...NOTE_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                className={`chip ${categoryFilter === cat ? 'on' : ''}`}
                onClick={() => setCategoryFilter(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          {loading ? (
            <p className="dash-empty">Loading notes…</p>
          ) : notes.length === 0 ? (
            <div className="dash-empty">
              {debouncedSearch
                ? `No notes found with headline matching "${debouncedSearch}".`
                : 'No notes yet. Click "+ New Note" to create one.'}
            </div>
          ) : (
            <ul className="notes-cards">
              {notes.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    className={`note-list-card ${selectedId === n.id ? 'on' : ''}`}
                    onClick={() => selectNote(n)}
                  >
                    <div className="note-list-top">
                      <strong>{n.pinned ? '📌 ' : ''}{n.headline}</strong>
                      {n.category && <span className="exch-tag">{n.category}</span>}
                    </div>
                    <p className="note-list-snippet">{previewTextFromNote(n) || 'No text blocks yet'}</p>
                    <div className="note-list-meta">
                      <span>{String(n.updated_at || n.created_at || '').slice(0, 16)}</span>
                      <span>
                        {(n.blocks || []).length} blocks
                        {n.screenshots?.length ? ` · ${n.screenshots.length} img` : ''}
                        {(n.ai_notes?.blocks?.length || n.ai_summary) ? ' · AI' : ''}
                      </span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <section className="notes-editor-pane panel">
          {error && <p className="error" style={{ marginBottom: '12px' }}>{error}</p>}
          {notice && <p className="success-msg" style={{ marginBottom: '12px' }}>{notice}</p>}

          {mode === 'view' && activeNote ? (
            <div className="note-reader">
              <header className="note-reader-head">
                <div>
                  <div className="note-reader-badges">
                    {activeNote.pinned && <span className="mkt-pill pre">Pinned</span>}
                    {activeNote.category && <span className="exch-tag">{activeNote.category}</span>}
                    <span className="muted small-txt">
                      Updated {String(activeNote.updated_at || activeNote.created_at || '').slice(0, 16)}
                    </span>
                  </div>
                  <h2>{activeNote.headline}</h2>
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn primary"
                    onClick={() => generateAiNotesForSaved(activeNote.id)}
                    disabled={aiGeneratingId === activeNote.id || saving}
                  >
                    {aiGeneratingId === activeNote.id
                      ? 'Generating AI Notes…'
                      : activeNote.ai_notes?.blocks?.length || activeNote.ai_summary
                      ? '↻ Refresh AI Notes'
                      : '✨ Generate AI Notes'}
                  </button>
                  <button type="button" className="btn" onClick={() => setMode('edit')}>
                    Edit note
                  </button>
                  <button type="button" className="btn danger" onClick={deleteSelectedNote} disabled={saving}>
                    Delete
                  </button>
                </div>
              </header>

              {activeNote.screenshots?.length > 0 && (
                <div className={`chart-gallery count-${Math.min(3, activeNote.screenshots.length)}`}>
                  {activeNote.screenshots.map((name, idx) => (
                    <a
                      key={`${name}-${idx}`}
                      href={imageUrl(name)}
                      target="_blank"
                      rel="noreferrer"
                      className="chart-gallery-item"
                    >
                      <img className="chart" src={imageUrl(name)} alt={`${activeNote.headline} screenshot ${idx + 1}`} />
                    </a>
                  ))}
                </div>
              )}

              <div className="note-reader-blocks">
                {(activeNote.blocks || []).map((b, idx) => (
                  <NoteBlockView key={b.id || idx} block={b} />
                ))}
              </div>

              {aiGeneratingId === activeNote.id && (
                <div className="note-ai-section" style={{ marginTop: '18px' }}>
                  <div className="note-ai-section-head">
                    <strong>✨ Generating AI Notes…</strong>
                  </div>
                  <p className="muted small-txt" style={{ margin: 0 }}>
                    Reading your headline, content, and attached screenshots to create structured points &amp; highlights…
                  </p>
                </div>
              )}

              {activeNote.ai_notes && (activeNote.ai_notes.blocks?.length > 0 || activeNote.ai_notes.summary) && (
                <div className="note-ai-section" style={{ marginTop: '18px' }}>
                  <div className="note-ai-section-head">
                    <div>
                      <strong>AI Generated Notes</strong>
                      {activeNote.ai_notes.headline && activeNote.ai_notes.headline !== activeNote.headline && (
                        <span className="muted small-txt" style={{ marginLeft: '8px' }}>
                          · {activeNote.ai_notes.headline}
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      {activeNote.ai_notes.blocks?.length > 0 && (
                        <button
                          type="button"
                          className="btn ghost btn-sm"
                          onClick={() => mergeAiNotesIntoNote(activeNote)}
                          disabled={saving}
                        >
                          + Merge into Note
                        </button>
                      )}
                    </div>
                  </div>
                  {activeNote.ai_notes.summary && (
                    <p className="note-view-para muted" style={{ fontSize: '14px' }}>
                      {activeNote.ai_notes.summary}
                    </p>
                  )}
                  <div className="note-reader-blocks">
                    {(activeNote.ai_notes.blocks || []).map((b, idx) => (
                      <NoteBlockView key={b.id || idx} block={b} />
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <form className="form" onSubmit={saveNote}>
              <div className="note-editor-top">
                <h2 style={{ margin: 0 }}>{draft.id ? 'Edit Note' : 'New Note'}</h2>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <label className="check small-txt" style={{ margin: 0 }}>
                    <input
                      type="checkbox"
                      checked={draft.pinned}
                      onChange={(e) => setDraft((p) => ({ ...p, pinned: e.target.checked }))}
                    />
                    Pin
                  </label>
                  {draft.id && (
                    <button type="button" className="btn ghost btn-sm" onClick={() => setMode('view')}>
                      Preview
                    </button>
                  )}
                </div>
              </div>

              <div className="note-headline-row">
                <label style={{ flex: 1 }}>
                  Headline *
                  <input
                    required
                    value={draft.headline}
                    onChange={(e) => setDraft((p) => ({ ...p, headline: e.target.value }))}
                    placeholder="e.g. Nifty Breakout Structure & Volume Rules"
                    className="note-headline-input"
                  />
                </label>
                <label style={{ width: '190px' }}>
                  Category
                  <select
                    value={draft.category}
                    onChange={(e) => setDraft((p) => ({ ...p, category: e.target.value }))}
                  >
                    {NOTE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </label>
              </div>

              {/* AI Note Assistance */}
              <div className="note-ai-bar">
                <div className="note-ai-top">
                  <strong>AI Note Assistant</strong>
                  <span className="muted small-txt">
                    Generates structured sub-headlines, paragraphs, bullet points &amp; highlights
                  </span>
                </div>
                <div className="note-ai-prompt-row">
                  <input
                    value={aiActionPrompt}
                    onChange={(e) => setAiActionPrompt(e.target.value)}
                    placeholder="Optional instruction for AI (e.g. Write 5 entry checklist points and a risk highlight)…"
                  />
                  <button
                    type="button"
                    className="btn"
                    onClick={() => runAiAssist('custom')}
                    disabled={!!aiBusy || !aiActionPrompt.trim()}
                  >
                    {aiBusy === 'custom' ? 'Thinking…' : 'Ask AI'}
                  </button>
                </div>
                <div className="note-ai-actions">
                  <button type="button" className="chip" onClick={() => runAiAssist('draft')} disabled={!!aiBusy}>
                    {aiBusy === 'draft' ? 'Drafting…' : 'AI Draft from Headline'}
                  </button>
                  <button type="button" className="chip" onClick={() => runAiAssist('points')} disabled={!!aiBusy}>
                    {aiBusy === 'points' ? 'Extracting…' : 'Convert to Points & Highlights'}
                  </button>
                  <button type="button" className="chip" onClick={() => runAiAssist('polish')} disabled={!!aiBusy}>
                    {aiBusy === 'polish' ? 'Polishing…' : 'Polish & Structure'}
                  </button>
                  <button
                    type="button"
                    className="chip"
                    onClick={() => runAiAssist('read_screenshots')}
                    disabled={!!aiBusy || images.length === 0}
                  >
                    {aiBusy === 'read_screenshots' ? 'Reading…' : 'Read Screenshots with AI'}
                  </button>
                </div>

                {aiSuggestion && (
                  <div className="note-ai-preview">
                    <div className="note-ai-preview-head">
                      <strong>AI Suggested Structure ({(aiSuggestion.blocks || []).length} blocks)</strong>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button type="button" className="btn primary btn-sm" onClick={() => applyAiSuggestion(false)}>
                          Replace blocks
                        </button>
                        <button type="button" className="btn btn-sm" onClick={() => applyAiSuggestion(true)}>
                          Append
                        </button>
                        <button type="button" className="btn ghost btn-sm" onClick={() => setAiSuggestion(null)}>
                          Dismiss
                        </button>
                      </div>
                    </div>
                    {aiSuggestion.headline && !draft.headline.trim() && (
                      <div className="small-txt"><strong>Suggested Headline:</strong> {aiSuggestion.headline}</div>
                    )}
                    <div className="note-reader-blocks">
                      {(aiSuggestion.blocks || []).map((b, idx) => (
                        <NoteBlockView key={idx} block={b} />
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Screenshots (low-KB compressed before saving) */}
              <div className="img-upload-section">
                <div className="img-upload-head">
                  <span>Screenshots ({images.length}/{MAX_NOTE_IMAGES})</span>
                  <span className="muted small-txt">
                    {compressingCount > 0
                      ? `Compressing ${compressingCount} image(s) to ≤${TARGET_MAX_IMAGE_KB} KB…`
                      : `Auto-compressed to low KB (≤${TARGET_MAX_IMAGE_KB} KB) before saving · Ctrl/Cmd+V`}
                  </span>
                </div>
                <div className="img-upload-grid">
                  {images.map((img, idx) => (
                    <div key={img.key} className="img-slot">
                      <img src={img.url} alt={`Note screenshot ${idx + 1}`} />
                      <div className="img-slot-bar">
                        <span className="img-size-badge">
                          #{idx + 1}
                          {img.compressedBytes
                            ? ` · ${formatFileSize(img.compressedBytes)}${
                                img.originalBytes && img.originalBytes > img.compressedBytes
                                  ? ` (from ${formatFileSize(img.originalBytes)})`
                                  : ''
                              }`
                            : ' · Saved'}
                        </span>
                        <button
                          type="button"
                          className="img-slot-remove"
                          onClick={() => removeImage(img.key)}
                          aria-label={`Remove screenshot ${idx + 1}`}
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ))}
                  {images.length < MAX_NOTE_IMAGES && (
                    <label
                      className="drop img-drop-slot"
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (e.dataTransfer?.files?.length) addImageFiles(e.dataTransfer.files);
                      }}
                    >
                      <span>
                        + Add screenshot ({images.length}/{MAX_NOTE_IMAGES})
                        <small className="muted" style={{ display: 'block', marginTop: 4 }}>
                          Click, drop, or Ctrl/Cmd+V
                        </small>
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        multiple
                        onChange={(e) => {
                          if (e.target.files?.length) addImageFiles(e.target.files);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>
              </div>

              {/* Structured Blocks */}
              <div className="note-blocks-section">
                <div className="note-blocks-toolbar">
                  <strong>Note Content Blocks</strong>
                  <div className="note-add-btns">
                    <button type="button" className="btn ghost btn-sm" onClick={() => addBlock('heading')}>
                      + Headline
                    </button>
                    <button type="button" className="btn ghost btn-sm" onClick={() => addBlock('paragraph')}>
                      + Paragraph
                    </button>
                    <button type="button" className="btn ghost btn-sm" onClick={() => addBlock('points')}>
                      + Points
                    </button>
                    <button type="button" className="btn ghost btn-sm" onClick={() => addBlock('highlight')}>
                      + Highlight
                    </button>
                  </div>
                </div>

                <div className="note-blocks-list">
                  {draft.blocks.map((block, idx) => (
                    <div key={block.id} className={`note-block-card type-${block.type}`}>
                      <div className="note-block-head">
                        <span className="exch-tag">
                          {block.type === 'heading'
                            ? 'Headline'
                            : block.type === 'points'
                            ? 'Points'
                            : block.type === 'highlight'
                            ? 'Highlight'
                            : 'Paragraph'}
                        </span>
                        <div style={{ display: 'flex', gap: '4px', marginLeft: 'auto' }}>
                          <button
                            type="button"
                            className="icon-btn"
                            disabled={idx === 0}
                            onClick={() => moveBlock(idx, -1)}
                            title="Move up"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            disabled={idx === draft.blocks.length - 1}
                            onClick={() => moveBlock(idx, 1)}
                            title="Move down"
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            className="icon-btn danger-txt"
                            onClick={() => removeBlock(block.id)}
                            title="Remove block"
                          >
                            ✕
                          </button>
                        </div>
                      </div>

                      {block.type === 'heading' && (
                        <input
                          value={block.text || ''}
                          onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                          placeholder="Section headline…"
                          className="note-subhead-input"
                        />
                      )}

                      {block.type === 'paragraph' && (
                        <textarea
                          rows={3}
                          value={block.text || ''}
                          onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                          placeholder="Write your paragraph…"
                        />
                      )}

                      {block.type === 'points' && (
                        <div className="note-points-editor">
                          <input
                            value={block.title || ''}
                            onChange={(e) => updateBlock(block.id, { title: e.target.value })}
                            placeholder="Optional bullet list heading…"
                            style={{ marginBottom: '6px' }}
                          />
                          {(block.items || ['']).map((pt, ptIdx) => (
                            <div key={ptIdx} className="note-point-row">
                              <span className="muted">•</span>
                              <input
                                value={pt}
                                onChange={(e) => updatePointItem(block.id, ptIdx, e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    addPointItem(block.id);
                                  }
                                }}
                                placeholder={`Point ${ptIdx + 1}…`}
                              />
                              <button
                                type="button"
                                className="icon-btn danger-txt"
                                onClick={() => removePointItem(block.id, ptIdx)}
                                aria-label="Remove point"
                              >
                                ✕
                              </button>
                            </div>
                          ))}
                          <button
                            type="button"
                            className="link-sm"
                            onClick={() => addPointItem(block.id)}
                          >
                            + Add bullet point
                          </button>
                        </div>
                      )}

                      {block.type === 'highlight' && (
                        <div className="note-highlight-editor">
                          <div className="note-highlight-controls">
                            <input
                              value={block.title || ''}
                              onChange={(e) => updateBlock(block.id, { title: e.target.value })}
                              placeholder="Highlight title (e.g. Golden Rule)…"
                              style={{ flex: 1 }}
                            />
                            <select
                              value={block.tone || 'accent'}
                              onChange={(e) => updateBlock(block.id, { tone: e.target.value })}
                              style={{ width: '165px' }}
                            >
                              {HIGHLIGHT_TONES.map((t) => (
                                <option key={t.value} value={t.value}>{t.label}</option>
                              ))}
                            </select>
                          </div>
                          <textarea
                            rows={2}
                            value={block.text || ''}
                            onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                            placeholder="Key highlight text…"
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <label className="check">
                <input
                  type="checkbox"
                  checked={autoAiOnSave}
                  onChange={(e) => setAutoAiOnSave(e.target.checked)}
                />
                Generate AI notes (points, highlights &amp; chart read) after saving
              </label>

              <div className="actions">
                {draft.id && (
                  <button
                    type="button"
                    className="btn danger"
                    onClick={deleteSelectedNote}
                    disabled={saving}
                    style={{ marginRight: 'auto' }}
                  >
                    Delete note
                  </button>
                )}
                {draft.id && (
                  <button type="button" className="btn" onClick={() => setMode('view')} disabled={saving}>
                    Cancel
                  </button>
                )}
                <button type="submit" className="btn primary" disabled={saving || compressingCount > 0}>
                  {compressingCount > 0 ? 'Compressing images…' : saving ? 'Saving…' : 'Save note'}
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
    </div>
  );
});

export default NotesPage;
