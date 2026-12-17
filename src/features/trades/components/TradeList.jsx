import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { formatMoney, imageUrl } from '../../../shared';
import { computeWinRate, tradesService } from '../services/tradesService.js';

const PAGE_SIZE = 10;

function getPageNumbers(current, totalPages) {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);
  if (start > 2) pages.push('...');
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < totalPages - 1) pages.push('...');
  pages.push(totalPages);
  return pages;
}

export default function TradeList({ currency = '₹', stockQuery = '', onClearStockSearch, onOpen }) {
  const [trades, setTrades] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loadingList, setLoadingList] = useState(true);
  const [stats, setStats] = useState(null);
  const [liveData, setLiveData] = useState(null);
  const [loadingLive, setLoadingLive] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [liveAiSummary, setLiveAiSummary] = useState('');
  const [notice, setNotice] = useState('');
  const [reloadTick, setReloadTick] = useState(0);
  const [filter, setFilter] = useState('');
  const [exchangeFilter, setExchangeFilter] = useState('');
  const [error, setError] = useState('');
  const [insights, setInsights] = useState('');
  const [reviewing, setReviewing] = useState(false);

  useEffect(() => {
    setPage(1);
  }, [stockQuery]);

  useEffect(() => {
    let cancelled = false;
    setLoadingList(true);
    tradesService
      .list({ result: filter, exchange: exchangeFilter, search: stockQuery, page, limit: PAGE_SIZE })
      .then((res) => {
        if (cancelled) return;
        if (Array.isArray(res)) {
          setTrades(res);
          setTotal(res.length);
          setTotalPages(1);
        } else {
          setTrades(res.items || []);
          setTotal(res.total || 0);
          setTotalPages(res.totalPages || 1);
          if (res.page && res.page !== page) setPage(res.page);
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setLoadingList(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filter, exchangeFilter, stockQuery, page, reloadTick]);

  useEffect(() => {
    tradesService.stats({ search: stockQuery }).then(setStats).catch(() => {});
    tradesService.livePnl({ search: stockQuery }).then(setLiveData).catch(() => {});
  }, [stockQuery, reloadTick]);

  const hasProcessing = trades.some((t) => t.ai_processing);
  useEffect(() => {
    if (!hasProcessing) return undefined;
    const id = setInterval(() => {
      tradesService
        .list({ result: filter, exchange: exchangeFilter, search: stockQuery, page, limit: PAGE_SIZE })
        .then((res) => {
          const rows = Array.isArray(res) ? res : res.items || [];
          setTrades(rows);
          if (!Array.isArray(res)) {
            setTotal(res.total || 0);
            setTotalPages(res.totalPages || 1);
          }
          if (!rows.some((r) => r.ai_processing)) {
            tradesService.stats({ search: stockQuery }).then(setStats).catch(() => {});
            tradesService.livePnl({ force: true, search: stockQuery }).then(setLiveData).catch(() => {});
          }
        })
        .catch(() => {});
    }, 3000);
    return () => clearInterval(id);
  }, [hasProcessing, filter, exchangeFilter, stockQuery, page]);

  const o = stats?.overall;
  const winRate = computeWinRate(o);

  async function review() {
    setReviewing(true);
    setError('');
    try {
      setInsights((await tradesService.insights()).insights);
    } catch (e) {
      setError(e.message);
    } finally {
      setReviewing(false);
    }
  }

  async function refreshLiveWithAi() {
    setLoadingLive(true);
    setError('');
    try {
      const res = await tradesService.livePnlWithAi();
      setLiveData(res);
      if (res.ai_summary) setLiveAiSummary(res.ai_summary);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoadingLive(false);
    }
  }

  async function recalculateAll() {
    setRecalculating(true);
    setError('');
    setNotice('');
    try {
      const res = await tradesService.recalculateAll();
      if (res?.livePnl) setLiveData(res.livePnl);
      else tradesService.livePnl({ force: true }).then(setLiveData).catch(() => {});
      tradesService.stats().then(setStats).catch(() => {});
      setReloadTick((t) => t + 1);
      setNotice(`Recalculated ${res?.total ?? 0} trades (${res?.updated ?? 0} updated).`);
    } catch (e) {
      setError(e.message);
    } finally {
      setRecalculating(false);
    }
  }

  const lt = liveData?.totals;

  return (
    <>
      {o && (
        <section className="stats">
          <div><span className="k">Closed trades</span><strong>{o.total}</strong></div>
          <div><span className="k">Win rate</span><strong>{winRate === null ? '–' : `${winRate}%`}</strong></div>
          <div>
            <span className="k">Realized P&amp;L</span>
            <strong className={Number(o.total_pnl) >= 0 ? 'win' : 'loss'}>
              {formatMoney(Number(o.total_pnl), currency)}
            </strong>
          </div>
          {lt && lt.open_positions > 0 ? (
            <div>
              <span className="k">Live Unrealized ({lt.open_positions} open)</span>
              <strong className={lt.total_unrealized_pnl >= 0 ? 'win' : 'loss'}>
                {formatMoney(lt.total_unrealized_pnl, currency)}
              </strong>
            </div>
          ) : (
            <div>
              <span className="k">Avg win / avg loss</span>
              <strong>
                {formatMoney(o.avg_win && Number(o.avg_win), currency)} / {formatMoney(o.avg_loss && Number(o.avg_loss), currency)}
              </strong>
            </div>
          )}
        </section>
      )}

      <div className="toolbar">
        <div className="dash-filters">
          <div className="tabs" role="tablist">
            {[['', 'All'], ['win', 'Wins'], ['loss', 'Losses'], ['open', 'Open']].map(([v, label]) => (
              <button
                key={v}
                className={filter === v ? 'tab on' : 'tab'}
                onClick={() => {
                  setFilter(v);
                  setPage(1);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="seg seg-xs" role="group" aria-label="Exchange filter">
            {[['', 'All Exch'], ['NSE', 'NSE'], ['BSE', 'BSE']].map(([ex, lbl]) => (
              <button
                key={ex}
                type="button"
                className={exchangeFilter === ex ? 'seg-btn on' : 'seg-btn'}
                onClick={() => {
                  setExchangeFilter(ex);
                  setPage(1);
                }}
              >
                {lbl}
              </button>
            ))}
          </div>
          {stockQuery && (
            <span className="mkt-pill open" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              Stock: {stockQuery.toUpperCase()}
              {onClearStockSearch && (
                <button type="button" className="link-sm" onClick={onClearStockSearch} aria-label="Clear stock filter">
                  ✕
                </button>
              )}
            </span>
          )}
        </div>
        <div className="dash-actions">
          <button className="btn" onClick={recalculateAll} disabled={recalculating}>
            {recalculating ? 'Recalculating…' : 'Recalculate All'}
          </button>
          <button className="btn primary" onClick={refreshLiveWithAi} disabled={loadingLive}>
            {loadingLive ? 'Fetching CMP & AI…' : 'Live Market & AI P&L'}
          </button>
          <button className="btn" onClick={review} disabled={reviewing}>
            {reviewing ? 'Reviewing…' : 'AI review'}
          </button>
        </div>
      </div>

      {error && <p className="error">{error}</p>}
      {notice && <p className="success-msg" style={{ marginBottom: '12px' }}>{notice}</p>}

      {liveAiSummary && (
        <section className="panel markdown">
          <div className="panel-head">
            <h2>AI Live Market &amp; Stock P&amp;L</h2>
            <button type="button" className="link-sm" onClick={() => setLiveAiSummary('')}>Dismiss</button>
          </div>
          <ReactMarkdown>{liveAiSummary}</ReactMarkdown>
        </section>
      )}

      {insights && (
        <section className="panel markdown">
          <ReactMarkdown>{insights}</ReactMarkdown>
        </section>
      )}

      {loadingList && trades.length === 0 ? (
        <p className="empty">Loading trades…</p>
      ) : trades.length === 0 ? (
        <p className="empty">No trades here yet. Log your first one to start building your journal.</p>
      ) : (
        <section className="panel" style={{ margin: 0, padding: '12px' }}>
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Chart</th>
                  <th>Stock / Symbol</th>
                  <th>Date (IST)</th>
                  <th>Qty</th>
                  <th>Entry</th>
                  <th>CMP (Google)</th>
                  <th>Invested</th>
                  <th>R:R</th>
                  <th>Risk</th>
                  <th>Open P&amp;L</th>
                  <th>P&amp;L</th>
                </tr>
              </thead>
              <tbody>
                {trades.map((t) => {
                  const live = liveData?.byTradeId?.[t.id];
                  const cmp = live?.cmp;
                  const dayPct = live?.day_change_pct;
                  const livePnl = live?.live_pnl;
                  const livePct = live?.live_pnl_pct;
                  return (
                    <tr key={t.id} className="clickable-row" onClick={() => onOpen(t.id)}>
                      <td>
                        <div className="thumb thumb-sm">
                          {t.screenshot_path ? (
                            <>
                              <img src={imageUrl(t.screenshot_path)} alt="" loading="lazy" />
                              {Array.isArray(t.screenshots) && t.screenshots.length > 1 && (
                                <span className="thumb-count">+{t.screenshots.length - 1}</span>
                              )}
                            </>
                          ) : (
                            <span>–</span>
                          )}
                        </div>
                      </td>
                      <td>
                        <div className="sym">
                          <span className="exch-tag">{t.exchange || 'NSE'}</span> {t.symbol}
                          <span className={`dir ${t.direction}`}>{t.direction}</span>
                          {t.ai_processing && <span className="badge processing">AI running…</span>}
                        </div>
                        <div className="meta">
                          {t.segment || 'Equity'}{t.timeframe ? ` · ${t.timeframe}` : ''}{t.setup ? ` · ${t.setup}` : ''}
                          {t.analyzed ? ' · AI reviewed' : ''}
                        </div>
                      </td>
                      <td>
                        <div>{String(t.traded_at).slice(0, 16)}</div>
                        {t.sell_at && <div className="meta">Sold: {String(t.sell_at).slice(0, 16)}</div>}
                      </td>
                      <td>{t.quantity ?? t.position_size ?? '–'}</td>
                      <td>
                        {t.entry_price ? `${currency}${t.entry_price}` : '–'}
                      </td>
                      <td>
                        {t.result === 'open' ? (
                          cmp !== null && cmp !== undefined ? (
                            <div>
                              <strong>{currency}{cmp}</strong>
                              {dayPct !== null && dayPct !== undefined && (
                                <div className={`meta ${dayPct >= 0 ? 'win' : 'loss'}`}>
                                  {dayPct >= 0 ? '+' : ''}{dayPct}%
                                </div>
                              )}
                            </div>
                          ) : (
                            <span className="muted">–</span>
                          )
                        ) : (
                          <span className="muted">–</span>
                        )}
                      </td>
                      <td>
                        {t.invested_amount !== null && t.invested_amount !== undefined
                          ? formatMoney(t.invested_amount, currency, { signed: false })
                          : '–'}
                      </td>
                      <td>{t.risk_reward_ratio || '–'}</td>
                      <td className="loss">
                        {t.risk_amount !== null && t.risk_amount !== undefined
                          ? formatMoney(t.risk_amount, currency, { signed: false })
                          : '–'}
                      </td>
                      <td style={{ textAlign: 'left', minWidth: 0 }}>
                        {t.result === 'open' && livePnl !== null && livePnl !== undefined ? (
                          <div>
                            <strong className={livePnl >= 0 ? 'win' : 'loss'}>
                              {formatMoney(livePnl, currency)}
                            </strong>
                            {livePct !== null && livePct !== undefined && (
                              <div className="meta">
                                {livePct >= 0 ? '+' : ''}{livePct}%
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="muted">–</span>
                        )}
                      </td>
                      <td style={{ textAlign: 'left', minWidth: 0 }}>
                        {t.result === 'open' ? (
                          <span className="muted">Open</span>
                        ) : (
                          <strong className={Number(t.pnl) >= 0 ? 'win' : 'loss'}>
                            {formatMoney(t.pnl, currency)}
                          </strong>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {total > 0 && (
            <div className="pagination-bar">
              <span className="muted small-txt">
                Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, total)} of {total} trades
                {loadingList ? ' (loading…)' : ''}
              </span>
              {totalPages > 1 && (
                <div className="pagination-controls" role="navigation" aria-label="Trades pagination">
                  <button
                    type="button"
                    className="btn ghost btn-sm"
                    disabled={page <= 1 || loadingList}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Prev
                  </button>
                  {getPageNumbers(page, totalPages).map((item, idx) =>
                    item === '...' ? (
                      <span key={`dots-${idx}`} className="muted" style={{ padding: '0 4px' }}>
                        …
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        className={item === page ? 'btn primary btn-sm' : 'btn ghost btn-sm'}
                        disabled={loadingList}
                        onClick={() => setPage(item)}
                      >
                        {item}
                      </button>
                    )
                  )}
                  <button
                    type="button"
                    className="btn ghost btn-sm"
                    disabled={page >= totalPages || loadingList}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </>
  );
}
