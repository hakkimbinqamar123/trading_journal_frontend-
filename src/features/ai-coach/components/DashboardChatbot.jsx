import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  CHAT_SUGGESTIONS,
  aiCoachService,
  buildLocalJournalSnapshot,
} from '../services/aiCoachService.js';

export default function DashboardChatbot({ filters, data, currency }) {
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      content: 'Ask me anything about your profits, losses, setups, or trading habits. I can read your filtered journal stats and recent trades.',
    },
  ]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [tall, setTall] = useState(false);
  const feedRef = useRef(null);

  useEffect(() => {
    if (feedRef.current) {
      feedRef.current.scrollTop = feedRef.current.scrollHeight;
    }
  }, [messages, busy]);

  async function send(textToSend) {
    const text = (textToSend ?? input).trim();
    if (!text || busy) return;
    setInput('');
    setError('');

    const nextMessages = [...messages, { role: 'user', content: text }];
    setMessages(nextMessages);
    setBusy(true);
    try {
      const apiHistory = nextMessages.filter((_, idx) => idx > 0 || nextMessages[0].role === 'user');
      const { reply } = await aiCoachService.sendChat({
        messages: apiHistory,
        ...filters,
      });
      setMessages((prev) => [...prev, { role: 'assistant', content: reply }]);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function onKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }

  function addLocalSnapshot() {
    setError('');
    setMessages((prev) => [
      ...prev,
      { role: 'assistant', content: buildLocalJournalSnapshot(data, currency) },
    ]);
  }

  function clearChat() {
    setError('');
    setMessages([
      {
        role: 'assistant',
        content: 'Chat cleared. Ask me about your P&L, setups, symbols, or recent trades.',
      },
    ]);
  }

  const closedCount = data?.overall?.closed_trades ?? 0;

  return (
    <div className={`chatbot ${tall ? 'chatbot-tall' : ''}`}>
      <div className="chat-bar">
        <span className="chat-ctx">
          Context: {closedCount} closed trade{closedCount === 1 ? '' : 's'}
          {filters?.symbol ? ` · ${filters.symbol}` : ''}
          {filters?.range && filters.range !== 'all' ? ` · ${filters.range.toUpperCase()}` : ''}
        </span>
        <div className="chat-tools">
          <button type="button" className="link-sm" onClick={() => setTall((v) => !v)}>
            {tall ? 'Compact' : 'Expand'}
          </button>
          <button type="button" className="link-sm" onClick={clearChat}>
            Clear
          </button>
        </div>
      </div>

      <div className="chat-feed" ref={feedRef}>
        {messages.map((m, i) => (
          <div key={i} className={`chat-msg ${m.role}`}>
            <div className="chat-bubble markdown">
              <ReactMarkdown>{m.content}</ReactMarkdown>
            </div>
          </div>
        ))}
        {busy && (
          <div className="chat-msg assistant">
            <div className="chat-bubble muted">Thinking about your trades…</div>
          </div>
        )}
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
        <button type="button" className="btn primary" onClick={() => send()} disabled={busy || !input.trim()}>
          Send
        </button>
      </div>
    </div>
  );
}
