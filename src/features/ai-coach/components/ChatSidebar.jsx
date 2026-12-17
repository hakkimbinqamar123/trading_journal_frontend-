import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { readJson, writeJson } from '../../../shared';
import { getMarketStatus } from '../../market';
import { markdownToNoteBlocks, notesService } from '../../notes';
import { dashboardService, loadTradingNotes } from '../../dashboard';
import {
  CHAT_SUGGESTIONS,
  aiCoachService,
  buildLocalJournalSnapshot,
} from '../services/aiCoachService.js';

const INITIAL_MSG = {
  role: 'assistant',
  content:
    'Ask me anything about your profits, losses, setups, or trading habits. I stay here as you switch pages.',
};

export default function ChatSidebar({ userId, isOpen, onOpen, onClose, chatContext, currency = '₹' }) {
  const storageKey = `trading_journal_chat_v1_${userId || 'anon'}`;

  const [messages, setMessages] = useState(() => {
    const saved = readJson(storageKey, null);
    return Array.isArray(saved) && saved.length ? saved : [INITIAL_MSG];
  });
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [savingNoteIdx, setSavingNoteIdx] = useState(null);
  const [savedNoteIdxs, setSavedNoteIdxs] = useState({});
  const [error, setError] = useState('');
  const [hasUnread, setHasUnread] = useState(false);
  const feedRef = useRef(null);
  const abortRef = useRef(null);
  const isOpenRef = useRef(isOpen);

  useEffect(() => {
    isOpenRef.current = isOpen;
    if (isOpen) setHasUnread(false);
  }, [isOpen]);

  useEffect(() => {
    const saved = readJson(storageKey, null);
    setMessages(Array.isArray(saved) && saved.length ? saved : [INITIAL_MSG]);
    setError('');
  }, [storageKey]);

  useEffect(() => {
    const toSave = messages.filter((m) => !m.streaming && m.content).slice(-40);
    if (toSave.length) {
      writeJson(storageKey, toSave);
    }
  }, [messages, storageKey]);

  useEffect(() => {
    if (isOpen && feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [messages, busy, isOpen]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  async function send(textToSend) {
    const text = (textToSend ?? input).trim();
    if (!text || busy) return;
    setInput('');
    setError('');

    const userMsg = { role: 'user', content: text };
    const nextHistory = [...messages, userMsg];
    const apiHistory = nextHistory
      .filter((m, idx) => (idx > 0 || m.role === 'user') && m.content && !m.streaming)
      .map(({ role, content }) => ({ role, content }));

    setMessages([...nextHistory, { role: 'assistant', content: '', streaming: true }]);
    setBusy(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const filters = chatContext?.filters || {};
      const mkt = getMarketStatus(new Date());
      const { reply } = await aiCoachService.streamChat(
        {
          messages: apiHistory,
          ...filters,
          notes: loadTradingNotes(),
          marketStatus: {
            status: mkt.status,
            label: mkt.label,
            istTime: mkt.ist.timeLabel,
            date: mkt.ist.fullDateLabel,
            holiday: mkt.holiday?.name || null,
          },
        },
        {
          signal: controller.signal,
          onDelta: (_delta, full) => {
            setMessages((prev) => {
              const copy = [...prev];
              const lastIdx = copy.length - 1;
              if (lastIdx >= 0 && copy[lastIdx].streaming) {
                copy[lastIdx] = { role: 'assistant', content: full, streaming: true };
              }
              return copy;
            });
          },
        }
      );

      setMessages((prev) => {
        const copy = [...prev];
        const lastIdx = copy.length - 1;
        if (lastIdx >= 0 && copy[lastIdx].streaming) {
          copy[lastIdx] = { role: 'assistant', content: reply || copy[lastIdx].content };
        } else if (reply) {
          copy.push({ role: 'assistant', content: reply });
        }
        return copy;
      });

      if (!isOpenRef.current) {
        setHasUnread(true);
      }
    } catch (e) {
      if (e?.name === 'AbortError') {
        setMessages((prev) => {
          const copy = [...prev];
          const lastIdx = copy.length - 1;
          if (lastIdx >= 0 && copy[lastIdx].streaming) {
            if (copy[lastIdx].content.trim()) {
              copy[lastIdx] = { role: 'assistant', content: copy[lastIdx].content };
            } else {
              copy.pop();
            }
          }
          return copy;
        });
      } else {
        setMessages((prev) => prev.filter((m) => !(m.streaming && !m.content)));
        setError(e.message || 'Chat failed');
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  }

  function stopGenerating() {
    abortRef.current?.abort();
  }

  function onKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }

  async function addLocalSnapshot() {
    setError('');
    let dashData = chatContext?.data;
    if (!dashData) {
      try {
        dashData = await dashboardService.getDashboard();
      } catch {
        dashData = null;
      }
    }
    setMessages((prev) => [
      ...prev,
      { role: 'assistant', content: buildLocalJournalSnapshot(dashData, currency) },
    ]);
  }

  async function saveMessageToNotes(idx) {
    const msg = messages[idx];
    if (!msg?.content || savingNoteIdx !== null) return;
    setSavingNoteIdx(idx);
    setError('');
    try {
      const prevUser = [...messages.slice(0, idx)].reverse().find((m) => m.role === 'user');
      const rawHeadline =
        prevUser?.content?.trim() ||
        msg.content.split(/\r?\n/)[0].replace(/^#+\s*/, '').replace(/\*\*/g, '').trim() ||
        'AI Coach Note';
      const headline = rawHeadline.slice(0, 120);
      const blocks = markdownToNoteBlocks(msg.content);
      await notesService.create({
        headline,
        category: 'General',
        pinned: false,
        blocks,
        ai_notes: { headline, summary: '', blocks },
      });
      setSavedNoteIdxs((prev) => ({ ...prev, [idx]: true }));
    } catch (e) {
      setError(e.message || 'Failed to save note.');
    } finally {
      setSavingNoteIdx(null);
    }
  }

  function clearChat() {
    abortRef.current?.abort();
    setBusy(false);
    setError('');
    const reset = [
      {
        role: 'assistant',
        content: 'Chat cleared. Ask me about your P&L, setups, symbols, or recent trades.',
      },
    ];
    setMessages(reset);
    writeJson(storageKey, reset);
  }

  const filters = chatContext?.filters;
  const closedCount = chatContext?.data?.overall?.closed_trades;

  return (
    <>
      {isOpen && <div className="chat-sidebar-backdrop" onClick={onClose} />}

      <aside
        className={`chat-sidebar ${isOpen ? 'open' : 'closed'}`}
        aria-label="AI Coach Sidebar"
        aria-hidden={!isOpen}
      >
        <div className="chat-sidebar-head">
          <div className="chat-sidebar-title">
            <span className={`chat-status-dot ${busy ? 'busy' : 'ready'}`} />
            <strong>AI Coach</strong>
            {busy && <span className="muted small-txt">Replying…</span>}
          </div>
          <div className="chat-tools">
            <button type="button" className="link-sm" onClick={clearChat}>
              Clear
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={onClose}
              aria-label="Close AI Coach"
              title="Close AI Coach"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="chat-bar" style={{ padding: '0 2px' }}>
          <span className="chat-ctx">
            {closedCount !== undefined
              ? `Context: Full App (${closedCount} closed · Capital · Live CMP)`
              : 'Context: Full App (Dashboard · Capital · Live CMP · Rules)'}
            {filters?.symbol ? ` · ${filters.symbol}` : ''}
            {filters?.range && filters.range !== 'all' ? ` · ${filters.range.toUpperCase()}` : ''}
          </span>
        </div>

        <div className="chat-feed" ref={feedRef}>
          {messages.map((m, i) => (
            <div key={i} className={`chat-msg ${m.role}`}>
              <div className="chat-bubble markdown">
                {m.streaming && !m.content ? (
                  <span className="muted">Thinking…</span>
                ) : (
                  <ReactMarkdown>{m.content}</ReactMarkdown>
                )}
              </div>
              {m.role === 'assistant' && !m.streaming && m.content && i > 0 && (
                <button
                  type="button"
                  className="chat-save-note"
                  onClick={() => saveMessageToNotes(i)}
                  disabled={savingNoteIdx === i || savedNoteIdxs[i]}
                >
                  {savingNoteIdx === i
                    ? 'Saving…'
                    : savedNoteIdxs[i]
                    ? 'Saved to Notes ✓'
                    : '+ Save to Notes'}
                </button>
              )}
            </div>
          ))}
        </div>

        {error && (
          <div className="chat-err">
            <span>{error}</span>
            <button type="button" className="link-sm" onClick={addLocalSnapshot}>
              Show local P&amp;L summary instead
            </button>
          </div>
        )}

        <div className="chat-prompts">
          {CHAT_SUGGESTIONS.map((s) => (
            <button key={s} type="button" className="chip" onClick={() => send(s)} disabled={busy}>
              {s}
            </button>
          ))}
        </div>

        <div className="chat-input-row">
          <textarea
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Ask about your P&L, setups, or mistakes…"
            disabled={busy}
          />
          {busy ? (
            <button type="button" className="btn" onClick={stopGenerating}>
              Stop
            </button>
          ) : (
            <button type="button" className="btn primary" onClick={() => send()} disabled={!input.trim()}>
              Send
            </button>
          )}
        </div>
      </aside>

      {!isOpen && (
        <button
          type="button"
          className="chat-fab"
          onClick={onOpen}
          aria-label="Open AI Coach"
          title="Open AI Coach sidebar"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
          </svg>
          <span>{busy ? 'AI Replying…' : 'AI Coach'}</span>
          {hasUnread && <span className="chat-unread-dot" />}
        </button>
      )}
    </>
  );
}
