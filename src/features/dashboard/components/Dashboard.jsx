import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { formatMoney, imageUrl } from '../../../shared';
import { getMarketStatus, getUpcomingHolidays } from '../../market';
import {
  CapitalAllocationChart,
  RiskVsRewardChart,
  capitalService,
} from '../../capital';
import { tradesService } from '../../trades';
import {
  CHART_TYPE_LABELS,
  WIDGET_CHART_OPTIONS,
  WIDGET_HEIGHT_OPTIONS,
  WIDGET_META_BY_ID,
  WIDGET_SPAN_OPTIONS,
  dashboardService,
  hideWidgetInConfig,
  loadTradingNotes,
  moveVisibleWidgetInConfig,
  normalizeWidgetHeight,
  reorderWidgetsById,
  saveTradingNotes,
  setWidgetChartTypeInConfig,
  setWidgetHeightInConfig,
  setWidgetSpanInConfig,
  widgetSpanClass,
} from '../services/dashboardService.js';
import {
  EquityCurveChart,
  PnlBarChart,
  PnlCalendar,
  RankedBreakdownList,
  WinLossDonut,
} from './DashboardCharts.jsx';
import CustomizeModal from './CustomizeModal.jsx';

function KpiGrid({ overall, liveTotals, liveLoading, enabledKpis, currency, onOpenTrade }) {
  if (!overall) return null;
  const c = currency;
  const streakLabel =
    overall.current_streak.type === 'win'
      ? `${overall.current_streak.count}W streak`
      : overall.current_streak.type === 'loss'
      ? `${overall.current_streak.count}L streak`
      : '–';

  const openCount = liveTotals?.open_positions ?? overall.open_trades ?? 0;
  const quotedCount = liveTotals?.quoted_open_positions ?? openCount;
  const hasQuotedOpen = openCount > 0 && liveTotals && quotedCount > 0;
  const openNetPnl = hasQuotedOpen ? Number(liveTotals.total_unrealized_pnl || 0) : null;
  const openPct = liveTotals?.open_unrealized_pct;

  const cards = {
    net_pnl: (
      <div className="kpi-card" key="net_pnl">
        <span className="k">Net Profit / Loss (Closed)</span>
        <strong className={overall.total_pnl >= 0 ? 'win' : 'loss'}>
          {formatMoney(overall.total_pnl, c)}
        </strong>
        <span className="kpi-sub">
          {overall.wins}W · {overall.losses}L · {overall.breakevens}BE
        </span>
      </div>
    ),
    open_pnl: (
      <div className="kpi-card" key="open_pnl">
        <span className="k">Open Trades Net P&amp;L</span>
        {overall.open_trades === 0 ? (
          <>
            <strong>{formatMoney(0, c, { signed: false })}</strong>
            <span className="kpi-sub">No open positions</span>
          </>
        ) : liveLoading && !liveTotals ? (
          <>
            <strong className="muted">…</strong>
            <span className="kpi-sub">Fetching live CMP ({overall.open_trades} open)</span>
          </>
        ) : hasQuotedOpen ? (
          <>
            <strong className={openNetPnl >= 0 ? 'win' : 'loss'}>
              {formatMoney(openNetPnl, c)}
            </strong>
            <span className="kpi-sub">
              {openCount} open
              {openPct !== null && openPct !== undefined
                ? ` (${openPct >= 0 ? '+' : ''}${openPct}%)`
                : ''}
              {liveTotals.open_invested > 0
                ? ` · Inv ${formatMoney(liveTotals.open_invested, c, { signed: false })}`
                : ''}
              {quotedCount < openCount ? ` · ${quotedCount}/${openCount} quoted` : ''}
            </span>
          </>
        ) : (
          <>
            <strong className="muted">–</strong>
            <span className="kpi-sub">{overall.open_trades} open · CMP unavailable</span>
          </>
        )}
      </div>
    ),
    win_rate: (
      <div className="kpi-card" key="win_rate">
        <span className="k">Win Rate</span>
        <strong>{overall.win_rate === null ? '–' : `${overall.win_rate}%`}</strong>
        <span className="kpi-sub">
          {overall.wins + overall.losses} decisive trades
        </span>
      </div>
    ),
    trade_counts: (
      <div className="kpi-card" key="trade_counts">
        <span className="k">Closed / Open</span>
        <strong>
          {overall.closed_trades} <span className="muted">/ {overall.open_trades}</span>
        </strong>
        <span className="kpi-sub">{overall.total_trades} total logged</span>
      </div>
    ),
    max_drawn_profit: (
      <div className="kpi-card" key="max_drawn_profit">
        <span className="k">Max Drawn Profit</span>
        <strong className={(overall.max_drawn_profit ?? 0) > 0 ? 'win' : ''}>
          {(overall.max_drawn_profit ?? 0) > 0
            ? formatMoney(overall.max_drawn_profit, c)
            : formatMoney(0, c, { signed: false })}
        </strong>
        <span className="kpi-sub">Peak cumulative profit</span>
      </div>
    ),
    max_drawdown: (
      <div className="kpi-card" key="max_drawdown">
        <span className="k">Max Drawdown</span>
        <strong className={overall.max_drawdown > 0 ? 'loss' : ''}>
          {overall.max_drawdown > 0 ? formatMoney(-overall.max_drawdown, c) : formatMoney(0, c, { signed: false })}
        </strong>
        <span className="kpi-sub">Peak-to-trough</span>
      </div>
    ),
    expectancy: (
      <div className="kpi-card" key="expectancy">
        <span className="k">Expectancy / Trade</span>
        <strong className={(overall.expectancy ?? 0) >= 0 ? 'win' : 'loss'}>
          {formatMoney(overall.expectancy, c)}
        </strong>
        <span className="kpi-sub">Average closed P&amp;L</span>
      </div>
    ),
    gross_pnl: (
      <div className="kpi-card" key="gross_pnl">
        <span className="k">Gross Profit / Loss</span>
        <strong className="kpi-split">
          <span className="win">+{formatMoney(overall.gross_profit, c, { signed: false })}</span>
          <span className="muted"> / </span>
          <span className="loss">-{formatMoney(overall.gross_loss, c, { signed: false })}</span>
        </strong>
        <span className="kpi-sub">Before net</span>
      </div>
    ),
    best_worst: (
      <div className="kpi-card" key="best_worst">
        <span className="k">Best / Worst Trade</span>
        <div className="kpi-split-btns">
          {overall.best_trade ? (
            <button type="button" className="link-inline win" onClick={() => onOpenTrade(overall.best_trade.id)}>
              {formatMoney(overall.best_trade.pnl, c)}
            </button>
          ) : <span>–</span>}
          <span className="muted"> / </span>
          {overall.worst_trade ? (
            <button type="button" className="link-inline loss" onClick={() => onOpenTrade(overall.worst_trade.id)}>
              {formatMoney(overall.worst_trade.pnl, c)}
            </button>
          ) : <span>–</span>}
        </div>
        <span className="kpi-sub">
          {overall.best_trade?.symbol || '–'} · {overall.worst_trade?.symbol || '–'}
        </span>
      </div>
    ),
    streak: (
      <div className="kpi-card" key="streak">
        <span className="k">Current Streak</span>
        <strong className={overall.current_streak.type === 'win' ? 'win' : overall.current_streak.type === 'loss' ? 'loss' : ''}>
          {streakLabel}
        </strong>
        <span className="kpi-sub">
          Best: {overall.best_win_streak}W · Worst: {overall.worst_loss_streak}L
        </span>
      </div>
    ),
  };

  return <div className="kpi-grid">{enabledKpis.map((id) => cards[id]).filter(Boolean)}</div>;
}

function DirectionWidget({ items, currency }) {
  if (!items || items.length === 0) {
    return <div className="dash-empty">Log closed trades to compare long vs short.</div>;
  }
  return (
    <div className="dir-grid">
      {items.map((d) => (
        <div key={d.direction} className="dir-card">
          <div className="dir-head">
            <span className={`dir ${d.direction}`}>{d.direction.toUpperCase()}</span>
            <strong className={d.total_pnl >= 0 ? 'win' : 'loss'}>
              {formatMoney(d.total_pnl, currency)}
            </strong>
          </div>
          <div className="dir-meta">
            <span>{d.total} trades ({d.wins}W / {d.losses}L)</span>
            <span>WR: {d.win_rate === null ? '–' : `${d.win_rate}%`}</span>
          </div>
        </div>
      ))}
    </div>
  );
}

function TradingNotesWidget() {
  const [notes, setNotes] = useState(loadTradingNotes);
  const [savedAt, setSavedAt] = useState('');

  const update = (field) => (e) => {
    const next = { ...notes, [field]: e.target.value };
    setNotes(next);
    if (saveTradingNotes(next)) setSavedAt('Saved');
  };

  return (
    <div className="notes-widget">
      <div className="notes-targets">
        <label>
          Daily Profit Goal
          <input
            value={notes.dailyGoal}
            onChange={update('dailyGoal')}
            placeholder="e.g. +₹2,000"
          />
        </label>
        <label>
          Max Daily Loss
          <input
            value={notes.maxDailyLoss}
            onChange={update('maxDailyLoss')}
            placeholder="e.g. -₹1,000"
          />
        </label>
      </div>
      <label className="notes-area-lbl">
        <span>Trading Rules &amp; Checklist {savedAt && <em className="muted">· {savedAt}</em>}</span>
        <textarea
          rows={5}
          value={notes.rules}
          onChange={update('rules')}
          placeholder="Write your rules, reminders, or focus for this session…"
        />
      </label>
    </div>
  );
}

function MarketStatusWidget({ onOpenMarket }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const market = getMarketStatus(now);
  const upcoming = getUpcomingHolidays(market.ist.isoDate, 3);

  return (
    <div className="market-widget">
      <div className="chart-subbar">
        <span className={`mkt-pill ${market.tone}`}>{market.status}</span>
        <button type="button" className="link-sm" onClick={onOpenMarket}>
          Holiday calendar →
        </button>
      </div>
      <div className="ist-time" style={{ fontSize: '22px', marginTop: '4px' }}>{market.ist.timeLabel}</div>
      <div className="muted small-txt">{market.ist.fullDateLabel}</div>
      <div className="small-txt" style={{ marginTop: '6px' }}>{market.label}</div>

      <div style={{ marginTop: 'auto', paddingTop: '10px', borderTop: '1px solid var(--line)' }}>
        <div className="small-label muted">Upcoming NSE/BSE Holidays</div>
        <ul className="upcoming-list">
          {upcoming.map((h) => (
            <li key={h.date}>
              <span>{h.name}</span>
              <strong>{h.date}</strong>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function LiveMarketPnlWidget({
  currency,
  chartType = 'table',
  liveData,
  loading,
  aiLoading,
  error,
  onRefresh,
  onFetchAi,
}) {
  const [showAi, setShowAi] = useState(true);

  const stocks = (liveData?.byStock || []).filter((s) => s.open_count > 0);
  const totals = liveData?.totals;
  const totalOpenQty = Math.round(stocks.reduce((sum, s) => sum + Number(s.open_qty || 0), 0) * 100) / 100;
  const chartItems = stocks.map((s) => ({
    symbol: `${s.exchange || 'NSE'}:${s.symbol}`,
    total: s.open_count,
    wins: s.unrealized_pnl > 0 ? 1 : 0,
    losses: s.unrealized_pnl < 0 ? 1 : 0,
    total_pnl: s.unrealized_pnl,
    win_rate: s.unrealized_pct ?? 0,
  }));

  return (
    <div className="budget-widget">
      <div className="chart-subbar" style={{ gap: '8px', flexWrap: 'wrap' }}>
        <span className="muted small-txt">
          {totals ? (
            <>
              Open ({totals.open_positions}) Net P&amp;L:{' '}
              <strong className={totals.total_unrealized_pnl >= 0 ? 'win' : 'loss'}>
                {formatMoney(totals.total_unrealized_pnl, currency)}
              </strong>{' '}
              · Combined (Closed + Open):{' '}
              <strong className={totals.net_combined_pnl >= 0 ? 'win' : 'loss'}>
                {formatMoney(totals.net_combined_pnl, currency)}
              </strong>
            </>
          ) : loading ? (
            'Fetching NSE/BSE CMP…'
          ) : (
            'No live quotes loaded'
          )}
        </span>
        <div style={{ display: 'flex', gap: '6px', marginLeft: 'auto' }}>
          <button
            type="button"
            className="btn ghost btn-sm"
            onClick={onRefresh}
            disabled={loading || aiLoading}
          >
            {loading ? 'Refreshing…' : 'Refresh CMP'}
          </button>
          <button
            type="button"
            className="btn ghost btn-sm"
            onClick={async () => {
              const ok = await onFetchAi();
              if (ok) setShowAi(true);
            }}
            disabled={aiLoading || loading}
          >
            {aiLoading ? 'AI Analyzing…' : 'Fetch Live + AI P&L'}
          </button>
        </div>
      </div>

      {error && <p className="error">{error}</p>}

      {loading && !liveData ? (
        <p className="dash-empty">Loading live market prices…</p>
      ) : chartType === 'bar' || chartType === 'pie' ? (
        <RankedBreakdownList
          items={chartItems}
          labelKey="symbol"
          currency={currency}
          chartType={chartType}
          emptyText="No open trades with live CMP right now."
        />
      ) : stocks.length === 0 ? (
        <p className="dash-empty">No open trades right now. Open trades will show live CMP &amp; unrealized P&amp;L here.</p>
      ) : (
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Stock</th>
                <th>Open Qty</th>
                <th>Avg Entry</th>
                <th>CMP</th>
                <th>Current Value</th>
                <th>Open P&amp;L</th>
                <th>Combined P&amp;L</th>
              </tr>
            </thead>
            <tbody>
              {stocks.map((s) => (
                <tr key={`${s.exchange}:${s.symbol}`}>
                  <td>
                    <span className="exch-tag">{s.exchange || 'NSE'}</span>{' '}
                    <strong>{s.symbol}</strong>
                  </td>
                  <td>{s.open_qty || '–'}</td>
                  <td>{s.avg_entry != null ? formatMoney(s.avg_entry, currency, { signed: false }) : '–'}</td>
                  <td>
                    {s.cmp != null ? (
                      <>
                        <strong>{formatMoney(s.cmp, currency, { signed: false })}</strong>
                        {s.day_change_pct != null && (
                          <small
                            className={s.day_change_pct >= 0 ? 'win' : 'loss'}
                            style={{ marginLeft: 4 }}
                          >
                            ({s.day_change_pct >= 0 ? '+' : ''}
                            {s.day_change_pct}%)
                          </small>
                        )}
                      </>
                    ) : (
                      '–'
                    )}
                  </td>
                  <td>
                    {s.current_value != null
                      ? formatMoney(s.current_value, currency, { signed: false })
                      : '–'}
                  </td>
                  <td className={s.unrealized_pnl > 0 ? 'win' : s.unrealized_pnl < 0 ? 'loss' : 'muted'}>
                    {s.open_count > 0 ? (
                      <strong>{formatMoney(s.unrealized_pnl, currency)}</strong>
                    ) : (
                      '–'
                    )}
                  </td>
                  <td className={s.total_pnl >= 0 ? 'win' : 'loss'}>
                    <strong>{formatMoney(s.total_pnl, currency)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
            {totals && (
              <tfoot>
                <tr className="table-total-row">
                  <td><strong>Total Open ({totals.open_positions})</strong></td>
                  <td><strong>{totalOpenQty || '–'}</strong></td>
                  <td className="muted">–</td>
                  <td className="muted">–</td>
                  <td>
                    <strong>
                      {totals.open_current_value != null
                        ? formatMoney(totals.open_current_value, currency, { signed: false })
                        : '–'}
                    </strong>
                  </td>
                  <td className={totals.total_unrealized_pnl >= 0 ? 'win' : 'loss'}>
                    <strong>{formatMoney(totals.total_unrealized_pnl, currency)}</strong>
                  </td>
                  <td className={totals.net_combined_pnl >= 0 ? 'win' : 'loss'}>
                    <strong>{formatMoney(totals.net_combined_pnl, currency)}</strong>
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}

      {liveData?.ai_summary && showAi && (
        <div
          className="ai-body"
          style={{
            marginTop: '10px',
            padding: '10px 12px',
            borderTop: '1px solid var(--line)',
            fontSize: '13px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
            <strong style={{ fontSize: '12px' }}>AI Live Market &amp; Stock P&amp;L</strong>
            <button type="button" className="link-sm" onClick={() => setShowAi(false)}>
              Hide
            </button>
          </div>
          <ReactMarkdown>{liveData.ai_summary}</ReactMarkdown>
        </div>
      )}
    </div>
  );
}

function OpenTradesPnlWidget({
  openTrades = [],
  liveData,
  loading,
  error,
  currency,
  chartType = 'table',
  onRefresh,
  onOpenTrade,
  onNewTrade,
}) {
  const byTradeId = liveData?.byTradeId || {};
  const totals = liveData?.totals;

  const enriched = openTrades.map((t) => {
    const live = byTradeId[t.id] || null;
    const entry = t.entry_price != null ? Number(t.entry_price) : null;
    const qty = t.position_size != null ? Number(t.position_size) : 0;
    const invested =
      t.invested_amount != null
        ? Number(t.invested_amount)
        : entry != null && qty > 0
        ? Math.round(entry * qty * 100) / 100
        : 0;
    const cmp = live?.cmp ?? null;
    const currentValue = live?.current_value ?? (cmp != null && qty > 0 ? Math.round(cmp * qty * 100) / 100 : null);
    const livePnl = live?.live_pnl ?? null;
    const livePnlPct = live?.live_pnl_pct ?? null;
    return {
      ...t,
      entry,
      qty,
      invested,
      cmp,
      dayChangePct: live?.day_change_pct ?? null,
      currentValue,
      livePnl,
      livePnlPct,
    };
  });

  const quotedRows = enriched.filter((t) => t.livePnl !== null);
  const netOpenPnl =
    totals?.total_unrealized_pnl != null
      ? Number(totals.total_unrealized_pnl)
      : Math.round(quotedRows.reduce((s, t) => s + t.livePnl, 0) * 100) / 100;
  const totalOpenInvested =
    Math.round(enriched.reduce((s, t) => s + (t.invested || 0), 0) * 100) / 100;
  const quotedInvested =
    Math.round(quotedRows.reduce((s, t) => s + (t.invested || 0), 0) * 100) / 100;
  const totalCurrentValue =
    totals?.open_current_value != null
      ? Number(totals.open_current_value)
      : Math.round(quotedRows.reduce((s, t) => s + (t.currentValue || 0), 0) * 100) / 100;
  const netOpenPct =
    totals?.open_unrealized_pct != null
      ? totals.open_unrealized_pct
      : quotedInvested > 0
      ? Math.round((netOpenPnl / quotedInvested) * 10000) / 100
      : null;

  const chartItems = quotedRows.map((t) => ({
    symbol: `${t.exchange || 'NSE'}:${t.symbol}`,
    total: 1,
    wins: t.livePnl > 0 ? 1 : 0,
    losses: t.livePnl < 0 ? 1 : 0,
    total_pnl: t.livePnl,
    win_rate: t.livePnlPct ?? 0,
  }));

  return (
    <div className="budget-widget">
      <div className="chart-subbar" style={{ gap: '8px', flexWrap: 'wrap' }}>
        <span className="muted small-txt">
          Open positions only (excludes closed trades)
        </span>
        <button
          type="button"
          className="btn ghost btn-sm"
          onClick={onRefresh}
          disabled={loading}
          style={{ marginLeft: 'auto' }}
        >
          {loading ? 'Refreshing CMP…' : 'Refresh CMP'}
        </button>
      </div>

      {error && <p className="error">{error}</p>}

      {enriched.length === 0 ? (
        <div className="dash-empty">
          No open trades right now.{' '}
          <button type="button" className="link-inline" onClick={onNewTrade}>
            Log a trade
          </button>
        </div>
      ) : (
        <>
          <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))' }}>
            <div className="kpi-card">
              <span className="k">Net Open P&amp;L</span>
              {loading && !liveData ? (
                <>
                  <strong className="muted">…</strong>
                  <span className="kpi-sub">Fetching live CMP</span>
                </>
              ) : quotedRows.length > 0 ? (
                <>
                  <strong className={netOpenPnl >= 0 ? 'win' : 'loss'}>
                    {formatMoney(netOpenPnl, currency)}
                  </strong>
                  <span className="kpi-sub">
                    {netOpenPct !== null
                      ? `${netOpenPct >= 0 ? '+' : ''}${netOpenPct}% return`
                      : 'Live unrealized'}
                  </span>
                </>
              ) : (
                <>
                  <strong className="muted">–</strong>
                  <span className="kpi-sub">CMP unavailable</span>
                </>
              )}
            </div>

            <div className="kpi-card">
              <span className="k">Open Trades</span>
              <strong>{enriched.length}</strong>
              <span className="kpi-sub">
                {loading && !liveData
                  ? 'Quoting…'
                  : `${quotedRows.length}/${enriched.length} live quoted`}
              </span>
            </div>

            <div className="kpi-card">
              <span className="k">Open Invested</span>
              <strong>{formatMoney(totalOpenInvested, currency, { signed: false })}</strong>
              <span className="kpi-sub">Capital deployed</span>
            </div>

            <div className="kpi-card">
              <span className="k">Current Value</span>
              <strong>
                {quotedRows.length > 0
                  ? formatMoney(totalCurrentValue, currency, { signed: false })
                  : '–'}
              </strong>
              <span className="kpi-sub">At live CMP</span>
            </div>
          </div>

          {chartType === 'bar' || chartType === 'pie' ? (
            <RankedBreakdownList
              items={chartItems}
              labelKey="symbol"
              currency={currency}
              chartType={chartType}
              emptyText={loading ? 'Fetching live CMP…' : 'No live quotes available for open trades.'}
            />
          ) : (
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Stock</th>
                    <th>Qty</th>
                    <th>Entry</th>
                    <th>CMP</th>
                    <th>Invested</th>
                    <th>Open P&amp;L</th>
                  </tr>
                </thead>
                <tbody>
                  {enriched.map((t) => (
                    <tr
                      key={t.id}
                      className="clickable-row"
                      onClick={() => onOpenTrade?.(t.id)}
                      title="Open trade details"
                    >
                      <td>
                        <span className="exch-tag">{t.exchange || 'NSE'}</span>{' '}
                        <strong>{t.symbol}</strong>{' '}
                        <span className={`dir ${t.direction}`}>{t.direction}</span>
                      </td>
                      <td>{t.qty || '–'}</td>
                      <td>{t.entry != null ? formatMoney(t.entry, currency, { signed: false }) : '–'}</td>
                      <td>
                        {t.cmp != null ? (
                          <>
                            <strong>{formatMoney(t.cmp, currency, { signed: false })}</strong>
                            {t.dayChangePct != null && (
                              <small
                                className={t.dayChangePct >= 0 ? 'win' : 'loss'}
                                style={{ marginLeft: 4 }}
                              >
                                ({t.dayChangePct >= 0 ? '+' : ''}
                                {t.dayChangePct}%)
                              </small>
                            )}
                          </>
                        ) : loading ? (
                          <span className="muted">…</span>
                        ) : (
                          '–'
                        )}
                      </td>
                      <td>{formatMoney(t.invested, currency, { signed: false })}</td>
                      <td className={t.livePnl == null ? 'muted' : t.livePnl >= 0 ? 'win' : 'loss'}>
                        {t.livePnl != null ? (
                          <>
                            <strong>{formatMoney(t.livePnl, currency)}</strong>
                            {t.livePnlPct != null && (
                              <small style={{ marginLeft: 4 }}>
                                ({t.livePnlPct >= 0 ? '+' : ''}
                                {t.livePnlPct}%)
                              </small>
                            )}
                          </>
                        ) : (
                          '–'
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="table-total-row">
                    <td><strong>Net Open P&amp;L ({enriched.length})</strong></td>
                    <td className="muted">–</td>
                    <td className="muted">–</td>
                    <td className="muted">–</td>
                    <td><strong>{formatMoney(totalOpenInvested, currency, { signed: false })}</strong></td>
                    <td className={quotedRows.length === 0 ? 'muted' : netOpenPnl >= 0 ? 'win' : 'loss'}>
                      <strong>
                        {quotedRows.length > 0 ? formatMoney(netOpenPnl, currency) : '–'}
                      </strong>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function Dashboard({
  config,
  setConfig,
  stockQuery = '',
  stockSearchInput = '',
  onStockSearchChange,
  onClearStockSearch,
  knownSymbols = [],
  onOpenTrade,
  onNewTrade,
  onOpenCapital,
  onOpenMarket,
  onContextChange,
}) {
  const [filters, setFilters] = useState({
    range: 'all',
    from: '',
    to: '',
    symbol: '',
    setup: '',
    exchange: '',
  });
  const [data, setData] = useState(null);
  const [capitalData, setCapitalData] = useState(null);
  const [liveData, setLiveData] = useState(null);
  const [liveLoading, setLiveLoading] = useState(true);
  const [liveAiLoading, setLiveAiLoading] = useState(false);
  const [liveError, setLiveError] = useState('');
  const [loading, setLoading] = useState(true);
  const [recalculating, setRecalculating] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);
  const [error, setError] = useState('');
  const [editMode, setEditMode] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [dragId, setDragId] = useState(null);
  const [dragOverId, setDragOverId] = useState(null);
  const [resizingId, setResizingId] = useState(null);
  const gridRef = useRef(null);

  const currentFilterQuery =
    filters.range === 'custom'
      ? { from: filters.from, to: filters.to, symbol: filters.symbol, setup: filters.setup, exchange: filters.exchange, search: stockQuery }
      : { range: filters.range, symbol: filters.symbol, setup: filters.setup, exchange: filters.exchange, search: stockQuery };

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    const baseQuery =
      filters.range === 'custom'
        ? { from: filters.from, to: filters.to, symbol: filters.symbol, setup: filters.setup, exchange: filters.exchange }
        : { range: filters.range, symbol: filters.symbol, setup: filters.setup, exchange: filters.exchange };
    const query = stockQuery ? { ...baseQuery, search: stockQuery } : baseQuery;

    Promise.all([
      dashboardService.getDashboard(query),
      capitalService.getOverview().catch(() => null),
    ])
      .then(([res, capRes]) => {
        if (!cancelled) {
          setData(res);
          const q = stockQuery.trim().toUpperCase();
          if (q && capRes) {
            const matchingLedger = (capRes.ledger || []).filter((t) =>
              String(t.symbol || '').toUpperCase().includes(q)
            );
            const openMatching = matchingLedger.filter((t) => t.result === 'open');
            const deployed = Math.round(openMatching.reduce((s, t) => s + Number(t.invested_amount || 0), 0) * 100) / 100;
            const openRisk = Math.round(openMatching.reduce((s, t) => s + Number(t.risk_amount || 0), 0) * 100) / 100;
            const realized = Math.round(
              matchingLedger
                .filter((t) => t.result !== 'open')
                .reduce((s, t) => s + Number(t.pnl || 0), 0) * 100
            ) / 100;
            const initCap = Number(capRes.plan?.initial_capital || 0);
            setCapitalData({
              ...capRes,
              ledger: matchingLedger,
              summary: {
                ...capRes.summary,
                deployed_capital: deployed,
                open_risk: openRisk,
                realized_pnl: realized,
                current_equity: Math.round((initCap + realized) * 100) / 100,
                available_balance: Math.round((initCap + realized - deployed) * 100) / 100,
                slots_used: openMatching.length,
              },
            });
          } else {
            setCapitalData(capRes);
          }
          onContextChange?.({ filters: { ...filters, search: stockQuery }, data: res });
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filters, stockQuery, reloadTick]);

  useEffect(() => {
    let cancelled = false;
    setLiveLoading(true);
    setLiveError('');
    tradesService
      .livePnl({ ...currentFilterQuery, force: reloadTick > 0 })
      .then((res) => {
        if (!cancelled) setLiveData(res);
      })
      .catch((e) => {
        if (!cancelled) setLiveError(e.message || 'Failed to fetch live market prices.');
      })
      .finally(() => {
        if (!cancelled) setLiveLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [filters, stockQuery, reloadTick]);

  async function refreshLive({ force = true } = {}) {
    setLiveLoading(true);
    setLiveError('');
    try {
      const res = await tradesService.livePnl({ ...currentFilterQuery, force });
      setLiveData(res);
    } catch (e) {
      setLiveError(e.message || 'Failed to fetch live market prices.');
    } finally {
      setLiveLoading(false);
    }
  }

  async function fetchLiveAi() {
    setLiveAiLoading(true);
    setLiveError('');
    try {
      const res = await tradesService.livePnlWithAi(currentFilterQuery);
      setLiveData(res);
      return true;
    } catch (e) {
      setLiveError(e.message || 'AI live market analysis failed.');
      return false;
    } finally {
      setLiveAiLoading(false);
    }
  }

  async function recalculateAll() {
    setRecalculating(true);
    setError('');
    try {
      const res = await tradesService.recalculateAll();
      if (res?.livePnl) setLiveData(res.livePnl);
      setReloadTick((t) => t + 1);
    } catch (e) {
      setError(e.message);
    } finally {
      setRecalculating(false);
    }
  }

  function handleDrop(targetId) {
    if (dragId && dragId !== targetId) {
      setConfig((prev) => reorderWidgetsById(prev, dragId, targetId));
    }
    setDragId(null);
    setDragOverId(null);
  }

  function startResizeWidget(e, widget) {
    e.preventDefault();
    e.stopPropagation();
    const card = e.currentTarget.closest('.widget');
    if (!card) return;
    const rect = card.getBoundingClientRect();
    const startX = e.clientX;
    const startY = e.clientY;
    const startWidth = rect.width;
    const startHeight = rect.height;
    const gridWidth = gridRef.current?.clientWidth || rect.width * 3 || 1000;

    setResizingId(widget.id);

    const onMove = (ev) => {
      const nextHeight = normalizeWidgetHeight(startHeight + (ev.clientY - startY));
      const targetWidth = Math.max(180, startWidth + (ev.clientX - startX));
      const ratio = targetWidth / gridWidth;
      const nextSpan = ratio < 0.41 ? 1 : ratio < 0.59 ? 1.5 : ratio < 0.84 ? 2 : 3;

      setConfig((prev) => ({
        ...prev,
        widgets: prev.widgets.map((item) =>
          item.id === widget.id ? { ...item, span: nextSpan, height: nextHeight } : item
        ),
      }));
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setResizingId(null);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  const visibleWidgets = config.widgets.filter((w) => w.visible);
  const currency = config.currency || capitalData?.plan?.currency || '₹';

  function renderWidgetBody(id) {
    const chartType = config.chartTypes?.[id];
    switch (id) {
      case 'kpi-summary':
        return (
          <KpiGrid
            overall={data?.overall}
            liveTotals={liveData?.totals}
            liveLoading={liveLoading}
            enabledKpis={config.enabledKpis}
            currency={currency}
            onOpenTrade={onOpenTrade}
          />
        );
      case 'open-trades-pnl':
        return (
          <OpenTradesPnlWidget
            openTrades={data?.openTrades}
            liveData={liveData}
            loading={liveLoading}
            error={liveError}
            currency={currency}
            chartType={chartType || 'table'}
            onRefresh={() => refreshLive({ force: true })}
            onOpenTrade={onOpenTrade}
            onNewTrade={onNewTrade}
          />
        );
      case 'equity-curve':
        return (
          <EquityCurveChart
            data={data?.equityCurve}
            currency={currency}
            chartType={chartType || 'area'}
            onOpenTrade={onOpenTrade}
          />
        );
      case 'capital-allocation':
        return (
          <div className="budget-widget">
            <div className="chart-subbar">
              <span className="muted small-txt">
                {capitalData?.plan ? `1:${capitalData.plan.risk_reward_ratio} · ${capitalData.plan.risk_percent}% risk` : ''}
              </span>
              <button type="button" className="link-sm" onClick={onOpenCapital}>
                Edit plan →
              </button>
            </div>
            <CapitalAllocationChart
              plan={capitalData?.plan}
              summary={capitalData?.summary}
              capitalCurve={capitalData?.capitalCurve}
              currency={currency}
              chartType={chartType || 'pie'}
            />
          </div>
        );
      case 'risk-reward-analysis':
        return (
          <div className="budget-widget">
            <div className="chart-subbar">
              <span className="muted small-txt">
                {chartType === 'line' || chartType === 'area' ? 'Capital Equity vs Initial' : 'Risk & Reward Breakdown'}
              </span>
              <button type="button" className="link-sm" onClick={onOpenCapital}>
                Open Capital Plan →
              </button>
            </div>
            <RiskVsRewardChart
              plan={capitalData?.plan}
              summary={capitalData?.summary}
              capitalCurve={capitalData?.capitalCurve}
              currency={currency}
              chartType={chartType || 'bar'}
            />
          </div>
        );
      case 'market-status':
        return <MarketStatusWidget onOpenMarket={onOpenMarket} />;
      case 'pnl-bars':
        return (
          <PnlBarChart
            dailyPnl={data?.dailyPnl}
            monthlyPnl={data?.monthlyPnl}
            equityCurve={data?.equityCurve}
            currency={currency}
            chartType={chartType || 'bar'}
            onOpenTrade={onOpenTrade}
          />
        );
      case 'win-loss-breakdown':
        return (
          <WinLossDonut
            overall={data?.overall}
            currency={currency}
            chartType={chartType || 'pie'}
          />
        );
      case 'pnl-calendar':
        return (
          <PnlCalendar
            dailyPnl={data?.dailyPnl}
            equityCurve={data?.equityCurve}
            currency={currency}
            onOpenTrade={onOpenTrade}
          />
        );
      case 'setup-performance':
        return (
          <RankedBreakdownList
            items={data?.bySetup}
            labelKey="setup"
            currency={currency}
            chartType={chartType || 'bar'}
            emptyText="Log closed trades with setup tags to see setup P&L."
          />
        );
      case 'symbol-performance':
        return (
          <RankedBreakdownList
            items={data?.bySymbol}
            labelKey="symbol"
            currency={currency}
            chartType={chartType || 'bar'}
            emptyText="No closed trades yet."
          />
        );
      case 'direction-stats':
        return <DirectionWidget items={data?.byDirection} currency={currency} />;
      case 'emotion-stats':
        return (
          <RankedBreakdownList
            items={data?.byEmotion}
            labelKey="emotion"
            currency={currency}
            chartType={chartType || 'bar'}
            emptyText="Log how you felt on trades to track emotional impact."
          />
        );
      case 'recent-trades':
        if (!data?.recentTrades?.length) {
          return (
            <div className="dash-empty">
              No trades match this filter yet.{' '}
              <button type="button" className="link-inline" onClick={onNewTrade}>
                Log a trade
              </button>
            </div>
          );
        }
        return (
          <ul className="dash-trades">
            {data.recentTrades.map((t) => (
              <li key={t.id}>
                <button type="button" className="row compact-row" onClick={() => onOpenTrade(t.id)}>
                  <div className="thumb thumb-sm">
                    {t.screenshot_path ? (
                      <>
                        <img src={imageUrl(t.screenshot_path)} alt="" loading="lazy" />
                        {Array.isArray(t.screenshots) && t.screenshots.length > 1 && (
                          <span className="thumb-count">+{t.screenshots.length - 1}</span>
                        )}
                      </>
                    ) : (
                      <span>No chart</span>
                    )}
                  </div>
                  <div className="grow">
                    <div className="sym">
                      {t.symbol} <span className={`dir ${t.direction}`}>{t.direction}</span>
                    </div>
                    <div className="meta">
                      {t.traded_at.slice(0, 16)}
                      {t.timeframe ? ` · ${t.timeframe}` : ''}
                      {t.setup ? ` · ${t.setup}` : ''}
                    </div>
                  </div>
                  {t.analyzed ? <span className="badge">AI reviewed</span> : null}
                  {(() => {
                    if (t.result !== 'open') {
                      return <div className={`pnl ${t.result}`}>{formatMoney(t.pnl, currency)}</div>;
                    }
                    const live = liveData?.byTradeId?.[t.id];
                    if (live && live.live_pnl !== null && live.live_pnl !== undefined) {
                      return (
                        <div className={`pnl ${live.live_pnl >= 0 ? 'win' : 'loss'}`}>
                          {formatMoney(live.live_pnl, currency)}
                        </div>
                      );
                    }
                    return <div className="pnl open">Open</div>;
                  })()}
                </button>
              </li>
            ))}
          </ul>
        );
      case 'live-market-pnl':
        return (
          <LiveMarketPnlWidget
            currency={currency}
            chartType={chartType || 'table'}
            liveData={liveData}
            loading={liveLoading}
            aiLoading={liveAiLoading}
            error={liveError}
            onRefresh={() => refreshLive({ force: true })}
            onFetchAi={fetchLiveAi}
          />
        );
      case 'trading-notes':
        return <TradingNotesWidget />;
      default:
        return null;
    }
  }

  return (
    <div className={`dashboard density-${config.density || 'comfortable'}`}>
      <div className="dash-toolbar">
        <div className="dash-filters">
          <div className="seg" role="group" aria-label="Date range">
            {[
              ['all', 'All'],
              ['7d', '7D'],
              ['30d', '30D'],
              ['90d', '90D'],
              ['ytd', 'YTD'],
              ['custom', 'Custom'],
            ].map(([val, lbl]) => (
              <button
                key={val}
                type="button"
                className={filters.range === val ? 'seg-btn on' : 'seg-btn'}
                onClick={() => setFilters((f) => ({ ...f, range: val }))}
              >
                {lbl}
              </button>
            ))}
          </div>

          {filters.range === 'custom' && (
            <div className="custom-dates">
              <input
                type="date"
                value={filters.from}
                onChange={(e) => setFilters((f) => ({ ...f, from: e.target.value }))}
                aria-label="From date"
              />
              <span className="muted">to</span>
              <input
                type="date"
                value={filters.to}
                onChange={(e) => setFilters((f) => ({ ...f, to: e.target.value }))}
                aria-label="To date"
              />
            </div>
          )}

          <select
            className="filter-select"
            value={filters.exchange}
            onChange={(e) => setFilters((f) => ({ ...f, exchange: e.target.value }))}
            aria-label="Filter by exchange"
          >
            <option value="">NSE + BSE</option>
            <option value="NSE">NSE</option>
            <option value="BSE">BSE</option>
          </select>

          <select
            className="filter-select"
            value={filters.symbol}
            onChange={(e) => setFilters((f) => ({ ...f, symbol: e.target.value }))}
            aria-label="Filter by symbol"
          >
            <option value="">All stocks</option>
            {(data?.filters?.symbols || []).map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <select
            className="filter-select"
            value={filters.setup}
            onChange={(e) => setFilters((f) => ({ ...f, setup: e.target.value }))}
            aria-label="Filter by setup"
          >
            <option value="">All setups</option>
            {(data?.filters?.setups || []).map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>

          <div className="dash-stock-search">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" className="muted" style={{ flex: 'none' }}>
              <circle cx="11" cy="11" r="7" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <input
              type="search"
              className="topbar-search-input"
              list="dash-stock-symbols"
              value={stockSearchInput}
              onChange={(e) => onStockSearchChange?.(e.target.value)}
              placeholder="Search stock…"
              aria-label="Search stock across app"
            />
            <datalist id="dash-stock-symbols">
              {(data?.filters?.symbols || knownSymbols).map((s) => (
                <option key={s} value={s} />
              ))}
            </datalist>
            {stockSearchInput && (
              <button
                type="button"
                className="link-sm"
                onClick={onClearStockSearch}
                aria-label="Clear stock search"
              >
                ✕
              </button>
            )}
          </div>
        </div>

        <div className="dash-actions">
          <button
            type="button"
            className="btn"
            onClick={recalculateAll}
            disabled={recalculating || loading}
          >
            {recalculating ? 'Recalculating…' : 'Recalculate All'}
          </button>
          <button
            type="button"
            className={`btn ${editMode ? 'primary' : ''}`}
            onClick={() => setEditMode((v) => !v)}
          >
            {editMode ? 'Done editing' : 'Edit layout'}
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => setCustomizeOpen(true)}
          >
            Customize
          </button>
        </div>
      </div>

      {editMode && (
        <div className="edit-banner">
          <span>
            Drag widgets to reorder, use <strong>W</strong> / <strong>H</strong> buttons or drag any widget&apos;s bottom-right corner to resize width &amp; length.
          </span>
          <button type="button" className="link-sm" onClick={() => setCustomizeOpen(true)}>
            Add / toggle widgets
          </button>
        </div>
      )}

      {error && <p className="error">{error}</p>}

      {loading && !data ? (
        <p className="empty">Loading dashboard…</p>
      ) : visibleWidgets.length === 0 ? (
        <div className="panel empty-dash">
          <p className="muted">All dashboard widgets are hidden.</p>
          <button type="button" className="btn primary" onClick={() => setCustomizeOpen(true)}>
            Choose widgets
          </button>
        </div>
      ) : (
        <div className="dash-grid" ref={gridRef}>
          {visibleWidgets.map((w, idx) => {
            const meta = WIDGET_META_BY_ID[w.id];
            if (!meta) return null;
            const hasFixedHeight = Boolean(w.height);
            return (
              <section
                key={w.id}
                className={`widget ${widgetSpanClass(w.span)} ${hasFixedHeight ? 'has-fixed-height' : ''} ${editMode ? 'editing' : ''} ${resizingId === w.id ? 'resizing' : ''} ${dragOverId === w.id ? 'drag-over' : ''}`}
                style={hasFixedHeight ? { height: `${w.height}px` } : undefined}
                draggable={editMode && !resizingId}
                onDragStart={() => setDragId(w.id)}
                onDragOver={(e) => {
                  if (!editMode || resizingId) return;
                  e.preventDefault();
                  if (dragOverId !== w.id) setDragOverId(w.id);
                }}
                onDragLeave={() => {
                  if (dragOverId === w.id) setDragOverId(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDrop(w.id);
                }}
                onDragEnd={() => {
                  setDragId(null);
                  setDragOverId(null);
                }}
              >
                <header className="widget-head">
                  <div className="widget-title">
                    {editMode && <span className="drag-handle" title="Drag to reorder">⋮⋮</span>}
                    <h2>{meta.title}</h2>
                  </div>
                  <div className="widget-head-right">
                    {WIDGET_CHART_OPTIONS[w.id] && (
                      <div className="seg seg-xs" role="group" aria-label={`${meta.title} chart type`}>
                        {WIDGET_CHART_OPTIONS[w.id].map((ct) => {
                          const currentCt = config.chartTypes?.[w.id] || WIDGET_CHART_OPTIONS[w.id][0];
                          return (
                            <button
                              key={ct}
                              type="button"
                              className={currentCt === ct ? 'seg-btn on' : 'seg-btn'}
                              onClick={() => setConfig((p) => setWidgetChartTypeInConfig(p, w.id, ct))}
                            >
                              {CHART_TYPE_LABELS[ct]}
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {editMode && (
                      <div className="widget-edit-ctrls">
                        <div className="seg seg-xs" role="group" aria-label={`${meta.title} width`}>
                          <span className="seg-lbl">W</span>
                          {WIDGET_SPAN_OPTIONS.map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              className={w.span === opt.value ? 'seg-btn on' : 'seg-btn'}
                              onClick={() => setConfig((p) => setWidgetSpanInConfig(p, w.id, opt.value))}
                              title={opt.title}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                        <div className="seg seg-xs" role="group" aria-label={`${meta.title} height`}>
                          <span className="seg-lbl">H</span>
                          {WIDGET_HEIGHT_OPTIONS.map((opt) => (
                            <button
                              key={String(opt.value)}
                              type="button"
                              className={(w.height ?? null) === opt.value ? 'seg-btn on' : 'seg-btn'}
                              onClick={() => setConfig((p) => setWidgetHeightInConfig(p, w.id, opt.value))}
                              title={opt.value ? `Height: ${opt.value}px` : 'Auto height'}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          className="icon-btn"
                          disabled={idx === 0}
                          onClick={() => setConfig((p) => moveVisibleWidgetInConfig(p, w.id, -1))}
                          title="Move earlier"
                        >
                          ←
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          disabled={idx === visibleWidgets.length - 1}
                          onClick={() => setConfig((p) => moveVisibleWidgetInConfig(p, w.id, 1))}
                          title="Move later"
                        >
                          →
                        </button>
                        <button
                          type="button"
                          className="icon-btn danger-txt"
                          onClick={() => setConfig((p) => hideWidgetInConfig(p, w.id))}
                          title="Hide widget"
                        >
                          ✕
                        </button>
                      </div>
                    )}
                  </div>
                </header>
                <div className="widget-body">{renderWidgetBody(w.id)}</div>
                {editMode && (
                  <button
                    type="button"
                    className="widget-resize-handle"
                    onPointerDown={(e) => startResizeWidget(e, w)}
                    onDoubleClick={() => setConfig((p) => setWidgetHeightInConfig(p, w.id, null))}
                    title="Drag to resize width & length (double-click to reset height)"
                    aria-label={`Resize ${meta.title}`}
                  >
                    {w.height ? `${w.height}px ` : ''}↘
                  </button>
                )}
              </section>
            );
          })}
        </div>
      )}

      {customizeOpen && (
        <CustomizeModal
          config={config}
          onChange={setConfig}
          onClose={() => setCustomizeOpen(false)}
        />
      )}
    </div>
  );
}
