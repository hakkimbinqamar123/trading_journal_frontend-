import { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { formatMoney, imageUrl } from '../../core/formatters.js';
import { getMarketStatus, getUpcomingHolidays } from '../../core/indianMarket.js';
import { capitalService } from '../capital/capital.service.js';
import { tradesService } from '../trades/trades.service.js';
import {
  CapitalAllocationChart,
  RiskVsRewardChart,
} from '../capital/CapitalCharts.jsx';
import {
  CHART_TYPE_LABELS,
  WIDGET_CHART_OPTIONS,
  WIDGET_META_BY_ID,
  dashboardService,
  hideWidgetInConfig,
  loadTradingNotes,
  moveVisibleWidgetInConfig,
  reorderWidgetsById,
  saveTradingNotes,
  setWidgetChartTypeInConfig,
  setWidgetSpanInConfig,
} from './dashboard.service.js';
import {
  EquityCurveChart,
  PnlBarChart,
  PnlCalendar,
  RankedBreakdownList,
  WinLossDonut,
} from './DashboardCharts.jsx';
import DashboardChatbot from './DashboardChatbot.jsx';
import CustomizeModal from './CustomizeModal.jsx';

function KpiGrid({ overall, enabledKpis, currency, onOpenTrade }) {
  if (!overall) return null;
  const c = currency;
  const streakLabel =
    overall.current_streak.type === 'win'
      ? `${overall.current_streak.count}W streak`
      : overall.current_streak.type === 'loss'
      ? `${overall.current_streak.count}L streak`
      : '–';

  const cards = {
    net_pnl: (
      <div className="kpi-card" key="net_pnl">
        <span className="k">Net Profit / Loss</span>
        <strong className={overall.total_pnl >= 0 ? 'win' : 'loss'}>
          {formatMoney(overall.total_pnl, c)}
        </strong>
        <span className="kpi-sub">
          {overall.wins}W · {overall.losses}L · {overall.breakevens}BE
        </span>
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

function LiveMarketPnlWidget({ currency, chartType = 'table' }) {
  const [liveData, setLiveData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [aiLoading, setAiLoading] = useState(false);
  const [error, setError] = useState('');
  const [showAi, setShowAi] = useState(true);

  async function loadLive({ force = false } = {}) {
    setLoading(true);
    setError('');
    try {
      const res = await tradesService.livePnl({ force });
      setLiveData(res);
    } catch (e) {
      setError(e.message || 'Failed to fetch live market prices.');
    } finally {
      setLoading(false);
    }
  }

  async function fetchAiPnl() {
    setAiLoading(true);
    setError('');
    try {
      const res = await tradesService.livePnlWithAi();
      setLiveData(res);
      setShowAi(true);
    } catch (e) {
      setError(e.message || 'AI live market analysis failed.');
    } finally {
      setAiLoading(false);
    }
  }

  useEffect(() => {
    loadLive();
  }, []);

  const stocks = (liveData?.byStock || []).filter((s) => s.open_count > 0);
  const totals = liveData?.totals;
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
          {totals
            ? `Open: ${totals.open_positions} · Unrealized: ${formatMoney(totals.total_unrealized_pnl, currency)} · Net: ${formatMoney(totals.net_combined_pnl, currency)}`
            : loading
            ? 'Fetching NSE/BSE CMP…'
            : 'No live quotes loaded'}
        </span>
        <div style={{ display: 'flex', gap: '6px', marginLeft: 'auto' }}>
          <button
            type="button"
            className="btn ghost btn-sm"
            onClick={() => loadLive({ force: true })}
            disabled={loading || aiLoading}
          >
            {loading ? 'Refreshing…' : 'Refresh CMP'}
          </button>
          <button
            type="button"
            className="btn ghost btn-sm"
            onClick={fetchAiPnl}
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
                <th>Unrealized P&amp;L</th>
                <th>Net P&amp;L</th>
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

export default function Dashboard({
  config,
  setConfig,
  onOpenTrade,
  onNewTrade,
  onOpenCapital,
  onOpenMarket,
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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [editMode, setEditMode] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [dragId, setDragId] = useState(null);
  const [dragOverId, setDragOverId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    const query =
      filters.range === 'custom'
        ? { from: filters.from, to: filters.to, symbol: filters.symbol, setup: filters.setup, exchange: filters.exchange }
        : { range: filters.range, symbol: filters.symbol, setup: filters.setup, exchange: filters.exchange };

    Promise.all([
      dashboardService.getDashboard(query),
      capitalService.getOverview().catch(() => null),
    ])
      .then(([res, capRes]) => {
        if (!cancelled) {
          setData(res);
          setCapitalData(capRes);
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
  }, [filters]);

  function handleDrop(targetId) {
    if (dragId && dragId !== targetId) {
      setConfig((prev) => reorderWidgetsById(prev, dragId, targetId));
    }
    setDragId(null);
    setDragOverId(null);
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
            enabledKpis={config.enabledKpis}
            currency={currency}
            onOpenTrade={onOpenTrade}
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
      case 'chatbot':
        return (
          <DashboardChatbot
            filters={filters}
            data={data}
            currency={currency}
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
                      <img src={imageUrl(t.screenshot_path)} alt="" loading="lazy" />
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
                  <div className={`pnl ${t.result}`}>
                    {t.result === 'open' ? 'Open' : formatMoney(t.pnl, currency)}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        );
      case 'live-market-pnl':
        return <LiveMarketPnlWidget currency={currency} chartType={chartType || 'table'} />;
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
        </div>

        <div className="dash-actions">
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
          <span>Drag widgets to reorder, resize width (1 col / 2 col / Full), or hide any widget.</span>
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
        <div className="dash-grid">
          {visibleWidgets.map((w, idx) => {
            const meta = WIDGET_META_BY_ID[w.id];
            if (!meta) return null;
            return (
              <section
                key={w.id}
                className={`widget span-${w.span} ${editMode ? 'editing' : ''} ${dragOverId === w.id ? 'drag-over' : ''}`}
                draggable={editMode}
                onDragStart={() => setDragId(w.id)}
                onDragOver={(e) => {
                  if (!editMode) return;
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
                      <div className="seg seg-xs">
                        {[
                          [1, 'S'],
                          [2, 'M'],
                          [3, 'L'],
                        ].map(([sp, lbl]) => (
                          <button
                            key={sp}
                            type="button"
                            className={w.span === sp ? 'seg-btn on' : 'seg-btn'}
                            onClick={() => setConfig((p) => setWidgetSpanInConfig(p, w.id, sp))}
                            title={`Width: ${sp === 3 ? 'Full' : `${sp} col`}`}
                          >
                            {lbl}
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
