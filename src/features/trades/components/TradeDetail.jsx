import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { formatMoney, imageUrl } from '../../../shared';
import { checkTradingDate } from '../../market';
import { markdownToNoteBlocks, notesService } from '../../notes';
import { parseTrailingHistory, tradesService } from '../services/tradesService.js';

const show = (v) => (v === null || v === undefined || v === '' ? '–' : v);

export default function TradeDetail({ id, currency = '₹', onEdit, onDeleted, onBack }) {
  const [t, setT] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [noteSaved, setNoteSaved] = useState(false);

  // Trailing Stop Loss state
  const [trailPrice, setTrailPrice] = useState('');
  const [trailNote, setTrailNote] = useState('');
  const [trailingBusy, setTrailingBusy] = useState(false);

  // Close Trade state
  const [exitPrice, setExitPrice] = useState('');
  const [sellAt, setSellAt] = useState('');
  const [closeBrokerage, setCloseBrokerage] = useState('');
  const [closeNotes, setCloseNotes] = useState('');
  const [closingBusy, setClosingBusy] = useState(false);

  // Live Market Quote (CMP & Unrealized P&L)
  const [liveQuote, setLiveQuote] = useState(null);
  const [liveLoading, setLiveLoading] = useState(false);

  async function refreshLiveQuote(tradeId, { force = false } = {}) {
    setLiveLoading(true);
    try {
      const res = await tradesService.livePnl({ force });
      setLiveQuote(res?.byTradeId?.[tradeId] || null);
    } catch {
      // keep existing quote or null if unavailable
    } finally {
      setLiveLoading(false);
    }
  }

  useEffect(() => {
    setLiveQuote(null);
    tradesService
      .get(id)
      .then((row) => {
        setT(row);
        if (row.brokerage !== null && row.brokerage !== undefined) {
          setCloseBrokerage(String(row.brokerage));
        }
        if (row.result === 'open') {
          refreshLiveQuote(row.id);
        }
      })
      .catch((e) => setError(e.message));
  }, [id]);

  useEffect(() => {
    if (!t?.ai_processing) return undefined;
    const timer = setInterval(() => {
      tradesService.get(id).then(setT).catch(() => {});
    }, 3000);
    return () => clearInterval(timer);
  }, [id, t?.ai_processing]);

  async function analyze() {
    setBusy(true);
    setError('');
    try {
      const res = await tradesService.analyze(id);
      if (res.trade) {
        setT(res.trade);
      } else {
        setT((p) => ({ ...p, ai_analysis: res.ai_analysis }));
      }
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitTrail(e) {
    e.preventDefault();
    setError('');
    setTrailingBusy(true);
    try {
      const updated = await tradesService.trailStopLoss(id, {
        stop_loss: Number(trailPrice),
        note: trailNote,
      });
      setT(updated);
      setTrailPrice('');
      setTrailNote('');
    } catch (err) {
      setError(err.message);
    } finally {
      setTrailingBusy(false);
    }
  }

  async function submitClose(e) {
    e.preventDefault();
    setError('');
    setClosingBusy(true);
    try {
      const updated = await tradesService.closeTrade(id, {
        exit_price: Number(exitPrice),
        sell_at: sellAt || undefined,
        brokerage: closeBrokerage !== '' ? Number(closeBrokerage) : undefined,
        outcome_notes: closeNotes,
      });
      setT(updated);
      setExitPrice('');
      setSellAt('');
      setCloseNotes('');
    } catch (err) {
      setError(err.message);
    } finally {
      setClosingBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm('Delete this trade and its screenshot?')) return;
    await tradesService.remove(id);
    onDeleted();
  }

  async function saveAnalysisToNotes() {
    if (!t?.ai_analysis || savingNote) return;
    setSavingNote(true);
    setError('');
    try {
      const headline = `${t.symbol} (${t.exchange || 'NSE'} · ${t.direction}) — AI Trade Review`;
      const blocks = markdownToNoteBlocks(t.ai_analysis);
      await notesService.create({
        headline,
        category: 'Stock Research',
        pinned: false,
        blocks,
        ai_notes: { headline, summary: '', blocks },
      });
      setNoteSaved(true);
    } catch (err) {
      setError(err.message || 'Failed to save to Notes.');
    } finally {
      setSavingNote(false);
    }
  }

  if (!t) return <p className="empty">{error || 'Loading…'}</p>;

  const dateInfo = checkTradingDate(t.traded_at);
  const invested =
    t.invested_amount !== null && t.invested_amount !== undefined
      ? t.invested_amount
      : t.entry_price && t.position_size
      ? Number(t.entry_price) * Number(t.position_size)
      : null;

  const trailHistory = parseTrailingHistory(t.trailing_sl_history);
  const entryNum = t.entry_price !== null ? Number(t.entry_price) : null;
  const slNum = t.stop_loss !== null ? Number(t.stop_loss) : null;
  const qtyNum = t.position_size !== null ? Number(t.position_size) : null;

  let lockedPnl = null;
  if (entryNum && slNum && qtyNum) {
    const isProfitLocked = t.direction === 'short' ? slNum <= entryNum : slNum >= entryNum;
    if (isProfitLocked) {
      lockedPnl = Math.round(Math.abs(slNum - entryNum) * qtyNum * 100) / 100;
    }
  }

  let previewClosePnl = null;
  if (exitPrice !== '' && Number(exitPrice) > 0 && entryNum && qtyNum) {
    const diff = t.direction === 'short' ? entryNum - Number(exitPrice) : Number(exitPrice) - entryNum;
    previewClosePnl = Math.round(diff * qtyNum * 100) / 100;
  }

  return (
    <article className="detail">
      <button className="link" onClick={onBack}>Back</button>
      <header className="detail-head">
        <h1>
          <span className="exch-tag" style={{ fontSize: '14px', verticalAlign: 'middle' }}>{t.exchange || 'NSE'}</span>{' '}
          {t.symbol} <span className={`dir ${t.direction}`}>{t.direction}</span>
        </h1>
        <div
          className={`pnl big ${
            t.result === 'open' && liveQuote?.live_pnl != null
              ? liveQuote.live_pnl > 0
                ? 'win'
                : liveQuote.live_pnl < 0
                ? 'loss'
                : 'open'
              : t.result
          }`}
        >
          {t.result === 'open' ? (
            liveQuote?.live_pnl != null ? (
              <span>
                {formatMoney(liveQuote.live_pnl, currency)}{' '}
                <small className="muted" style={{ fontSize: '0.5em', fontWeight: 500 }}>
                  ({liveQuote.live_pnl_pct >= 0 ? '+' : ''}
                  {liveQuote.live_pnl_pct}% live)
                </small>
              </span>
            ) : (
              'Open'
            )
          ) : (
            formatMoney(t.pnl, currency)
          )}
        </div>
      </header>

      {t.ai_processing && (
        <div className="sizing-hint-bar" style={{ marginBottom: '12px' }}>
          <span><strong>AI background task running…</strong> Extracting trade fields from screenshot and generating chart analysis.</span>
        </div>
      )}

      {dateInfo && !dateInfo.isOpenDay && (
        <div className="holiday-banner" style={{ marginBottom: '12px' }}>
          <strong>Note:</strong> {dateInfo.label}
        </div>
      )}

      {(() => {
        const gallery = Array.isArray(t.screenshots) && t.screenshots.length
          ? t.screenshots
          : t.screenshot_path
          ? [t.screenshot_path]
          : [];
        if (!gallery.length) return null;
        return (
          <div className={`chart-gallery count-${gallery.length}`}>
            {gallery.map((name, idx) => (
              <a
                key={`${name}-${idx}`}
                href={imageUrl(name)}
                target="_blank"
                rel="noreferrer"
                className="chart-gallery-item"
                title={`View screenshot ${idx + 1} full size`}
              >
                <img className="chart" src={imageUrl(name)} alt={`${t.symbol} chart ${idx + 1}`} />
              </a>
            ))}
          </div>
        );
      })()}

      <dl className="facts">
        <div><dt>Entry Date (IST)</dt><dd>{t.traded_at.slice(0, 16)}</dd></div>
        <div><dt>Sell Date (IST)</dt><dd>{t.sell_at ? t.sell_at.slice(0, 16) : '–'}</dd></div>
        <div><dt>Exchange / Seg</dt><dd>{t.exchange || 'NSE'} · {show(t.segment)}</dd></div>
        <div><dt>Timeframe</dt><dd>{show(t.timeframe)}</dd></div>
        <div><dt>Setup</dt><dd>{show(t.setup)}</dd></div>
        <div><dt>Entry</dt><dd>{show(t.entry_price)}</dd></div>
        {t.result === 'open' && (
          <div>
            <dt>
              CMP (Live){' '}
              <button
                type="button"
                className="link"
                style={{ fontSize: '11px', marginLeft: 4 }}
                onClick={() => refreshLiveQuote(t.id, { force: true })}
                disabled={liveLoading}
              >
                {liveLoading ? '...' : 'Refresh'}
              </button>
            </dt>
            <dd>
              {liveQuote?.cmp != null ? (
                <>
                  <strong>{formatMoney(liveQuote.cmp, currency, { signed: false })}</strong>
                  {liveQuote.day_change_pct != null && (
                    <span
                      className={liveQuote.day_change_pct >= 0 ? 'win' : 'loss'}
                      style={{ marginLeft: 6, fontSize: '12px' }}
                    >
                      ({liveQuote.day_change_pct >= 0 ? '+' : ''}
                      {liveQuote.day_change_pct}%)
                    </span>
                  )}
                </>
              ) : (
                '–'
              )}
            </dd>
          </div>
        )}
        {t.result === 'open' && liveQuote?.current_value != null && (
          <div>
            <dt>Current Value</dt>
            <dd>{formatMoney(liveQuote.current_value, currency, { signed: false })}</dd>
          </div>
        )}
        {t.result === 'open' && liveQuote?.live_pnl != null && (
          <div>
            <dt>Live Unrealized P&amp;L</dt>
            <dd className={liveQuote.live_pnl >= 0 ? 'win' : 'loss'}>
              <strong>
                {formatMoney(liveQuote.live_pnl, currency)}
                {liveQuote.live_pnl_pct != null
                  ? ` (${liveQuote.live_pnl_pct >= 0 ? '+' : ''}${liveQuote.live_pnl_pct}%)`
                  : ''}
              </strong>
            </dd>
          </div>
        )}
        <div><dt>Exit</dt><dd>{show(t.exit_price)}</dd></div>
        <div><dt>{t.initial_stop_loss && t.initial_stop_loss !== t.stop_loss ? 'Trailing SL' : 'Stop loss'}</dt><dd>{show(t.stop_loss)}</dd></div>
        {t.initial_stop_loss && t.initial_stop_loss !== t.stop_loss && (
          <div><dt>Initial SL</dt><dd>{show(t.initial_stop_loss)}</dd></div>
        )}
        <div><dt>Target</dt><dd>{show(t.take_profit)}</dd></div>
        <div><dt>Quantity</dt><dd>{show(t.position_size)}</dd></div>
        <div><dt>Invested</dt><dd>{invested !== null ? formatMoney(invested, currency, { signed: false }) : '–'}</dd></div>
        <div><dt>Risk Amount</dt><dd>{t.risk_amount !== null && t.risk_amount !== undefined ? formatMoney(t.risk_amount, currency, { signed: false }) : '–'}</dd></div>
        <div><dt>Risk : Reward</dt><dd>{show(t.risk_reward_ratio)}</dd></div>
        <div><dt>Brokerage</dt><dd>{t.brokerage !== null && t.brokerage !== undefined ? formatMoney(t.brokerage, currency, { signed: false }) : '–'}</dd></div>
        <div><dt>Balance</dt><dd>{t.balance_amount !== null && t.balance_amount !== undefined ? formatMoney(t.balance_amount, currency, { signed: false }) : '–'}</dd></div>
        <div><dt>Felt</dt><dd>{show(t.emotions)}</dd></div>
      </dl>

      {t.result === 'open' && (
        <div className="dash-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', marginBottom: '20px' }}>
          <section className="panel" style={{ margin: 0 }}>
            <div className="panel-head">
              <h2>Trailing Stop Loss</h2>
              {entryNum && (
                <button
                  type="button"
                  className="link-sm"
                  onClick={() => {
                    setTrailPrice(String(entryNum));
                    setTrailNote('Moved SL to breakeven');
                  }}
                >
                  Set Breakeven ({currency}{entryNum})
                </button>
              )}
            </div>
            <p className="muted small-txt" style={{ marginTop: 0 }}>
              Current SL: <strong>{currency}{show(t.stop_loss)}</strong>
              {t.initial_stop_loss ? ` (Initial: ${currency}${t.initial_stop_loss})` : ''}
              {lockedPnl !== null && (
                <span className="win"> · Profit locked: +{formatMoney(lockedPnl, currency, { signed: false })}</span>
              )}
            </p>
            <form className="form" style={{ gap: '10px' }} onSubmit={submitTrail}>
              <label>
                New Trailing Stop Loss ({currency}) *
                <input
                  type="number"
                  step="any"
                  min="0.000001"
                  required
                  value={trailPrice}
                  onChange={(e) => setTrailPrice(e.target.value)}
                  placeholder={`Current: ${show(t.stop_loss)}`}
                />
              </label>
              <label>
                Trail Note
                <input
                  value={trailNote}
                  onChange={(e) => setTrailNote(e.target.value)}
                  placeholder="e.g. Trailed below higher low"
                />
              </label>
              <button className="btn primary" disabled={trailingBusy}>
                {trailingBusy ? 'Updating SL…' : 'Update Trailing SL'}
              </button>
            </form>
          </section>

          <section className="panel" style={{ margin: 0 }}>
            <div className="panel-head">
              <h2>Close Trade</h2>
              {previewClosePnl !== null && (
                <strong className={previewClosePnl >= 0 ? 'win' : 'loss'}>
                  Est P&amp;L: {formatMoney(previewClosePnl, currency)}
                </strong>
              )}
            </div>
            <p className="muted small-txt" style={{ marginTop: 0 }}>
              Enter your exit price after closing this position to calculate realized P&amp;L and return capital to your balance.
            </p>
            <form className="form" style={{ gap: '10px' }} onSubmit={submitClose}>
              <label>
                Exit Price ({currency}) *
                <input
                  type="number"
                  step="any"
                  min="0.000001"
                  required
                  value={exitPrice}
                  onChange={(e) => setExitPrice(e.target.value)}
                  placeholder={`Target: ${show(t.take_profit)}`}
                />
              </label>
              <label>
                Sell Date &amp; Time (IST)
                <input
                  type="datetime-local"
                  value={sellAt}
                  onChange={(e) => setSellAt(e.target.value)}
                />
              </label>
              <label>
                Brokerage / Taxes ({currency})
                <input
                  type="number"
                  step="any"
                  value={closeBrokerage}
                  onChange={(e) => setCloseBrokerage(e.target.value)}
                  placeholder="Optional"
                />
              </label>
              <label>
                Outcome Notes
                <input
                  value={closeNotes}
                  onChange={(e) => setCloseNotes(e.target.value)}
                  placeholder="Hit target, trailed out, etc."
                />
              </label>
              <button className="btn primary" disabled={closingBusy}>
                {closingBusy ? 'Closing…' : 'Close Trade'}
              </button>
            </form>
          </section>
        </div>
      )}

      {trailHistory.length > 0 && (
        <section className="panel" style={{ marginTop: 0 }}>
          <h2 style={{ marginBottom: '10px' }}>Trailing Stop Loss History ({trailHistory.length})</h2>
          <ul className="limit-list" style={{ marginTop: 0 }}>
            {trailHistory.map((h, i) => (
              <li key={i} className="limit-item">
                <span>
                  <strong>{currency}{h.from ?? '–'} → {currency}{h.to}</strong>
                  {h.note ? <span className="muted"> · {h.note}</span> : null}
                </span>
                <span className="muted small-txt">{String(h.updated_at || '').slice(0, 16)} IST</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="note"><h2>Why I took it</h2><p>{show(t.reason)}</p></section>
      <section className="note"><h2>What decided the result</h2><p>{show(t.outcome_notes)}</p></section>

      <section className="panel">
        <div className="panel-head">
          <h2>AI analysis</h2>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            {t.ai_analysis && (
              <button
                type="button"
                className="btn ghost"
                onClick={saveAnalysisToNotes}
                disabled={savingNote || noteSaved}
              >
                {savingNote ? 'Saving…' : noteSaved ? 'Saved to Notes ✓' : '+ Save to Notes'}
              </button>
            )}
            <button className="btn" onClick={analyze} disabled={busy}>
              {busy ? 'Analyzing…' : t.ai_analysis ? 'Run again' : 'Analyze with AI'}
            </button>
          </div>
        </div>
        {t.ai_analysis ? (
          <div className="markdown"><ReactMarkdown>{t.ai_analysis}</ReactMarkdown></div>
        ) : (
          <p className="muted">No analysis yet. The AI reads your screenshot together with your notes and tells you what it sees.</p>
        )}
      </section>

      {error && <p className="error">{error}</p>}
      <div className="actions">
        <button className="btn danger" onClick={remove}>Delete</button>
        <button className="btn primary" onClick={onEdit}>Edit trade</button>
      </div>
    </article>
  );
}
