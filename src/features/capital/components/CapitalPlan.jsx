import { Suspense, lazy, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { formatMoney } from '../../../shared';
import { tradesService } from '../../trades';
import {
  capitalService,
  computePlanPreview,
  computePositionSize,
} from '../services/capitalService.js';

const CapitalAllocationChart = lazy(() =>
  import('./CapitalCharts.jsx').then((m) => ({ default: m.CapitalAllocationChart }))
);
const CapitalCurveChart = lazy(() =>
  import('./CapitalCharts.jsx').then((m) => ({ default: m.CapitalCurveChart }))
);
const RiskVsRewardChart = lazy(() =>
  import('./CapitalCharts.jsx').then((m) => ({ default: m.RiskVsRewardChart }))
);

const INITIAL_LEDGER_ROWS = 25;

const CapitalPlan = memo(function CapitalPlan({
  currency = '₹',
  stockQuery = '',
  onClearStockSearch,
  onOpenTrade,
  onNewTrade,
  onCurrencyChange,
}) {
  const initialCached = capitalService.getCachedOverview();
  const [data, setData] = useState(initialCached);
  const [editingPlan, setEditingPlan] = useState(false);
  const [ledgerFilter, setLedgerFilter] = useState('all'); // 'all' | 'open' | 'closed'
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_LEDGER_ROWS);
  const [allocChartType, setAllocChartType] = useState('pie');
  const [rrChartType, setRrChartType] = useState('bar');
  const [form, setForm] = useState(() =>
    initialCached?.plan
      ? {
          initial_capital: String(initialCached.plan.initial_capital),
          risk_percent: String(initialCached.plan.risk_percent),
          risk_reward_ratio: String(initialCached.plan.risk_reward_ratio),
          max_trades: String(initialCached.plan.max_trades),
          currency: initialCached.plan.currency || currency || '₹',
        }
      : {
          initial_capital: '100000',
          risk_percent: '1',
          risk_reward_ratio: '2',
          max_trades: '5',
          currency: currency || '₹',
        }
  );
  const [sizer, setSizer] = useState({
    direction: 'long',
    entryPrice: '',
    stopLoss: '',
  });
  const [loading, setLoading] = useState(!initialCached);
  const [saving, setSaving] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [liveData, setLiveData] = useState(() => tradesService.getCachedLivePnl({ search: stockQuery }));
  const [liveLoading, setLiveLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const hasDataRef = useRef(Boolean(initialCached));
  hasDataRef.current = Boolean(data);

  const refreshLive = useCallback(
    async ({ force = false } = {}) => {
      setLiveLoading(true);
      try {
        const liveRes = await tradesService.livePnl({ force, search: stockQuery });
        setLiveData(liveRes);
      } catch {
        // keep existing live data on transient failure
      } finally {
        setLiveLoading(false);
      }
    },
    [stockQuery]
  );

  const load = useCallback(
    async ({ force = false } = {}) => {
      if (!hasDataRef.current) setLoading(true);
      setError('');
      try {
        const res = await capitalService.getOverview({ force });
        setData(res);
        setForm({
          initial_capital: String(res.plan.initial_capital),
          risk_percent: String(res.plan.risk_percent),
          risk_reward_ratio: String(res.plan.risk_reward_ratio),
          max_trades: String(res.plan.max_trades),
          currency: res.plan.currency || currency || '₹',
        });
      } catch (e) {
        setError(e.message);
      } finally {
        setLoading(false);
      }
    },
    [currency]
  );

  useEffect(() => {
    let active = true;
    load();
    setLiveLoading(true);
    tradesService
      .livePnl({ search: stockQuery })
      .then((liveRes) => {
        if (active) setLiveData(liveRes);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLiveLoading(false);
      });
    return () => {
      active = false;
    };
  }, [load, stockQuery]);

  useEffect(() => {
    setVisibleLimit(INITIAL_LEDGER_ROWS);
  }, [ledgerFilter, stockQuery]);

  const savePlan = useCallback(
    async (e) => {
      e.preventDefault();
      setSaving(true);
      setError('');
      setMessage('');
      try {
        const updated = await capitalService.savePlan(form);
        setData(updated);
        onCurrencyChange?.(updated.plan.currency);
        setEditingPlan(false);
        setMessage('Capital & risk plan updated.');
      } catch (err) {
        setError(err.message);
      } finally {
        setSaving(false);
      }
    },
    [form, onCurrencyChange]
  );

  const preview = useMemo(() => computePlanPreview(form), [form]);
  const c = form.currency || '₹';

  const pos = useMemo(
    () =>
      computePositionSize({
        entryPrice: sizer.entryPrice,
        stopLoss: sizer.stopLoss,
        riskPerTrade: preview.risk_per_trade,
        maxCapitalPerTrade: preview.capital_per_trade,
        rrRatio: preview.risk_reward_ratio,
        direction: sizer.direction,
      }),
    [
      sizer.entryPrice,
      sizer.stopLoss,
      sizer.direction,
      preview.risk_per_trade,
      preview.capital_per_trade,
      preview.risk_reward_ratio,
    ]
  );

  const q = useMemo(() => stockQuery.trim().toUpperCase(), [stockQuery]);

  const stockLedger = useMemo(() => {
    const ledger = data?.ledger || [];
    if (!q) return ledger;
    return ledger.filter((t) => String(t.symbol || '').toUpperCase().includes(q));
  }, [data?.ledger, q]);

  const filteredLedger = useMemo(() => {
    if (ledgerFilter === 'all') return stockLedger;
    if (ledgerFilter === 'open') return stockLedger.filter((t) => t.result === 'open');
    return stockLedger.filter((t) => t.result !== 'open');
  }, [stockLedger, ledgerFilter]);

  const visibleLedger = useMemo(
    () => filteredLedger.slice(0, visibleLimit),
    [filteredLedger, visibleLimit]
  );

  const effectiveSummary = useMemo(() => {
    if (!q || !data?.summary) return data?.summary;
    let deployed = 0;
    let openRisk = 0;
    let realized = 0;
    let openCount = 0;
    for (const t of stockLedger) {
      if (t.result === 'open') {
        openCount += 1;
        deployed += Number(t.invested_amount || 0);
        openRisk += Number(t.risk_amount || 0);
      } else {
        realized += Number(t.pnl || 0);
      }
    }
    const initCap = Number(data.plan?.initial_capital || 0);
    const realizedRounded = Math.round(realized * 100) / 100;
    const deployedRounded = Math.round(deployed * 100) / 100;
    return {
      ...data.summary,
      deployed_capital: deployedRounded,
      open_risk: Math.round(openRisk * 100) / 100,
      realized_pnl: realizedRounded,
      slots_used: openCount,
      available_balance: Math.round((initCap + realizedRounded - deployedRounded) * 100) / 100,
      current_equity: Math.round((initCap + realizedRounded) * 100) / 100,
    };
  }, [q, data?.summary, data?.plan?.initial_capital, stockLedger]);

  const effectiveCurve = useMemo(() => {
    if (!q) return data?.capitalCurve;
    const curve = data?.capitalCurve || [];
    return [
      ...curve.slice(0, 1),
      ...curve.filter((pt, idx) => idx > 0 && String(pt.symbol || '').toUpperCase().includes(q)),
    ];
  }, [q, data?.capitalCurve]);

  const slotsUsed = effectiveSummary?.slots_used ?? 0;
  const slotsRemaining = Math.max(0, preview.max_trades - slotsUsed);

  const recalculateAll = useCallback(async () => {
    setRecalculating(true);
    setError('');
    setMessage('');
    try {
      const res = await tradesService.recalculateAll();
      await load({ force: true });
      if (res?.livePnl) setLiveData(res.livePnl);
      else refreshLive({ force: true });
      setMessage(`Recalculated all ${res?.total ?? 0} trades (${res?.updated ?? 0} updated).`);
    } catch (e) {
      setError(e.message);
    } finally {
      setRecalculating(false);
    }
  }, [load, refreshLive]);

  const toggleEditingPlan = useCallback(() => setEditingPlan((v) => !v), []);
  const closeEditingPlan = useCallback(() => setEditingPlan(false), []);
  const handleShowMoreRows = useCallback(
    () => setVisibleLimit((n) => n + INITIAL_LEDGER_ROWS),
    []
  );

  return (
    <div className="capital-page">
      <div className="dash-toolbar">
        <div>
          <h1 style={{ marginBottom: '2px' }}>Capital &amp; Risk Management</h1>
          <p className="muted small-txt" style={{ margin: 0 }}>
            Track capital allocation, risk per trade, risk-reward ratio, and dynamic trade balance.
            {q && (
              <span className="mkt-pill open" style={{ marginLeft: 8, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                Stock: {q}
                {onClearStockSearch && (
                  <button type="button" className="link-sm" onClick={onClearStockSearch} aria-label="Clear stock filter">
                    ✕
                  </button>
                )}
              </span>
            )}
          </p>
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
            className={`btn ${editingPlan ? 'primary' : ''}`}
            onClick={toggleEditingPlan}
          >
            {editingPlan ? 'Close editor' : 'Edit capital allocation'}
          </button>
          {onNewTrade && (
            <button type="button" className="btn primary" onClick={onNewTrade}>
              + Log trade
            </button>
          )}
        </div>
      </div>

      {error && <p className="error">{error}</p>}
      {message && !editingPlan && (
        <p className="success-msg" style={{ marginBottom: '14px' }}>{message}</p>
      )}

      {editingPlan && (
        <section className="panel" style={{ margin: '0 0 16px' }}>
          <div className="panel-head">
            <h2>Editable Capital &amp; Risk Rules</h2>
            <button type="button" className="link-sm" onClick={closeEditingPlan}>
              Cancel
            </button>
          </div>
          <form className="form" onSubmit={savePlan}>
            <div className="grid">
              <label>
                Initial Capital ({c})
                <input
                  type="number"
                  step="any"
                  min="1"
                  required
                  value={form.initial_capital}
                  onChange={(e) => setForm((p) => ({ ...p, initial_capital: e.target.value }))}
                />
              </label>
              <label>
                Risk per Trade (%)
                <input
                  type="number"
                  step="0.05"
                  min="0.05"
                  max="100"
                  required
                  value={form.risk_percent}
                  onChange={(e) => setForm((p) => ({ ...p, risk_percent: e.target.value }))}
                />
              </label>
              <label>
                Risk : Reward (1 : X)
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  value={form.risk_reward_ratio}
                  onChange={(e) => setForm((p) => ({ ...p, risk_reward_ratio: e.target.value }))}
                />
              </label>
              <label>
                Max Trades Allowed
                <input
                  type="number"
                  min="1"
                  max="100"
                  required
                  value={form.max_trades}
                  onChange={(e) => setForm((p) => ({ ...p, max_trades: e.target.value }))}
                />
              </label>
              <label>
                Currency
                <select
                  value={form.currency}
                  onChange={(e) => setForm((p) => ({ ...p, currency: e.target.value }))}
                >
                  <option value="₹">₹ (INR)</option>
                  <option value="$">$ (USD)</option>
                  <option value="€">€ (EUR)</option>
                </select>
              </label>
            </div>
            <div className="actions">
              <button type="button" className="btn" onClick={closeEditingPlan}>
                Cancel
              </button>
              <button className="btn primary" disabled={saving}>
                {saving ? 'Saving…' : 'Save capital plan'}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Charts placed on top */}
      <div className="dash-grid" style={{ marginBottom: '16px' }}>
        <section className="widget span-1">
          <header className="widget-head">
            <div className="widget-title"><h2>Capital Allocation</h2></div>
            <div className="seg seg-xs">
              {['pie', 'bar', 'line'].map((ct) => (
                <button
                  key={ct}
                  type="button"
                  className={allocChartType === ct ? 'seg-btn on' : 'seg-btn'}
                  onClick={() => setAllocChartType(ct)}
                >
                  {ct[0].toUpperCase() + ct.slice(1)}
                </button>
              ))}
            </div>
          </header>
          <div className="widget-body">
            <Suspense fallback={<div className="dash-empty">Loading chart…</div>}>
              <CapitalAllocationChart
                plan={data?.plan}
                summary={effectiveSummary}
                capitalCurve={effectiveCurve}
                currency={c}
                chartType={allocChartType}
              />
            </Suspense>
          </div>
        </section>

        <section className="widget span-1">
          <header className="widget-head">
            <div className="widget-title"><h2>Planned vs Actual R:R</h2></div>
            <div className="seg seg-xs">
              {['bar', 'pie', 'line'].map((ct) => (
                <button
                  key={ct}
                  type="button"
                  className={rrChartType === ct ? 'seg-btn on' : 'seg-btn'}
                  onClick={() => setRrChartType(ct)}
                >
                  {ct[0].toUpperCase() + ct.slice(1)}
                </button>
              ))}
            </div>
          </header>
          <div className="widget-body">
            <Suspense fallback={<div className="dash-empty">Loading chart…</div>}>
              <RiskVsRewardChart
                plan={data?.plan}
                summary={effectiveSummary}
                capitalCurve={effectiveCurve}
                currency={c}
                chartType={rrChartType}
              />
            </Suspense>
          </div>
        </section>

        <section className="widget span-1">
          <header className="widget-head">
            <div className="widget-title"><h2>Account Equity vs Initial</h2></div>
          </header>
          <div className="widget-body">
            <Suspense fallback={<div className="dash-empty">Loading chart…</div>}>
              <CapitalCurveChart
                capitalCurve={effectiveCurve}
                initialCapital={data?.plan?.initial_capital ?? preview.initial_capital}
                currency={c}
                area
              />
            </Suspense>
          </div>
        </section>
      </div>

      <section className="kpi-grid" style={{ marginBottom: '16px' }}>
        <div className="kpi-card">
          <span className="k">Capital / Trade</span>
          <strong>{formatMoney(preview.capital_per_trade, c, { signed: false })}</strong>
          <span className="kpi-sub">
            {formatMoney(preview.initial_capital, c, { signed: false })} ÷ {preview.max_trades} trades
          </span>
        </div>
        <div className="kpi-card">
          <span className="k">Max Risk / Trade</span>
          <strong className="loss">{formatMoney(preview.risk_per_trade, c, { signed: false })}</strong>
          <span className="kpi-sub">{preview.risk_percent}% of initial capital</span>
        </div>
        <div className="kpi-card">
          <span className="k">Target Profit / Win</span>
          <strong className="win">+{formatMoney(preview.reward_per_trade, c, { signed: false })}</strong>
          <span className="kpi-sub">At 1:{preview.risk_reward_ratio} R:R (BE WR {preview.breakeven_win_rate ?? '–'}%)</span>
        </div>
        <div className="kpi-card">
          <span className="k">Max Total Risk</span>
          <strong className="loss">{formatMoney(preview.total_risk_exposure, c, { signed: false })}</strong>
          <span className="kpi-sub">{preview.total_risk_percent}% if all {preview.max_trades} stop out</span>
        </div>
        {effectiveSummary && (
          <div className="kpi-card">
            <span className="k">{q ? `${q} Available` : 'Available Balance'}</span>
            <strong className={effectiveSummary.available_balance >= 0 ? 'win' : 'loss'}>
              {formatMoney(effectiveSummary.available_balance, c, { signed: false })}
            </strong>
            <span className="kpi-sub">
              Deployed: {formatMoney(effectiveSummary.deployed_capital, c, { signed: false })} · {slotsUsed}/{preview.max_trades} slots used
            </span>
          </div>
        )}
      </section>

      <div className="dash-grid">
        <section className="widget span-2">
          <header className="widget-head">
            <div className="widget-title">
              <h2>Trades Taken &amp; Dynamic Allocation</h2>
            </div>
            <div className="dash-filters">
              <button
                type="button"
                className="btn ghost btn-sm"
                onClick={() => refreshLive({ force: true })}
                disabled={liveLoading}
              >
                {liveLoading ? 'Refreshing CMP…' : 'Refresh Live CMP'}
              </button>
              <span className="mkt-pill pre">
                {slotsUsed}/{preview.max_trades} active · {slotsRemaining} slot{slotsRemaining === 1 ? '' : 's'} left
              </span>
              <div className="seg seg-xs">
                {[
                  ['all', 'All'],
                  ['open', 'Open'],
                  ['closed', 'Closed'],
                ].map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    className={ledgerFilter === k ? 'seg-btn on' : 'seg-btn'}
                    onClick={() => setLedgerFilter(k)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          </header>
          <div className="widget-body">
            {loading && !data ? (
              <p className="dash-empty">Loading trades…</p>
            ) : filteredLedger.length === 0 ? (
              <div className="dash-empty">
                {stockLedger.length === 0
                  ? q
                    ? `No trades found matching "${stockQuery}".`
                    : 'No trades taken yet. Whenever you take a trade, it will appear here dynamically with invested capital, quantity, R:R, risk, and balance left.'
                  : `No ${ledgerFilter} trades found.`}
                {stockLedger.length === 0 && !q && onNewTrade && (
                  <div style={{ marginTop: '12px' }}>
                    <button type="button" className="btn primary" onClick={onNewTrade}>
                      Log your first trade
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Stock</th>
                      <th>Date (IST)</th>
                      <th>Qty</th>
                      <th>Invested</th>
                      <th>CMP</th>
                      <th>Risk</th>
                      <th>R:R</th>
                      <th>P&amp;L</th>
                      <th>Balance Left</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleLedger.map((t) => {
                      const live = liveData?.byTradeId?.[t.id];
                      const isOpenWithLive = t.result === 'open' && live?.live_pnl != null;
                      const pnlClass = isOpenWithLive
                        ? live.live_pnl >= 0
                          ? 'win'
                          : 'loss'
                        : t.result === 'open'
                        ? 'muted'
                        : Number(t.pnl) >= 0
                        ? 'win'
                        : 'loss';
                      return (
                      <tr key={t.id} className="clickable-row" onClick={() => onOpenTrade?.(t.id)}>
                        <td><strong>#{t.trade_number}</strong></td>
                        <td>
                          <span className="exch-tag">{t.exchange || 'NSE'}</span>{' '}
                          <strong>{t.symbol}</strong>{' '}
                          <span className={`dir ${t.direction}`}>{t.direction}</span>
                        </td>
                        <td>{String(t.traded_at).slice(0, 16)}</td>
                        <td>{t.quantity ?? '–'}</td>
                        <td>{t.invested_amount !== null ? formatMoney(t.invested_amount, c, { signed: false }) : '–'}</td>
                        <td>
                          {t.result === 'open' && live?.cmp != null ? (
                            <>
                              {formatMoney(live.cmp, c, { signed: false })}
                              {live.day_change_pct != null && (
                                <small
                                  className={live.day_change_pct >= 0 ? 'win' : 'loss'}
                                  style={{ display: 'block', fontSize: '11px' }}
                                >
                                  {live.day_change_pct >= 0 ? '+' : ''}
                                  {live.day_change_pct}%
                                </small>
                              )}
                            </>
                          ) : (
                            '–'
                          )}
                        </td>
                        <td className="loss">{t.risk_amount !== null ? formatMoney(t.risk_amount, c, { signed: false }) : '–'}</td>
                        <td>{t.risk_reward_ratio || '–'}</td>
                        <td className={pnlClass}>
                          {isOpenWithLive ? (
                            <>
                              <strong>{formatMoney(live.live_pnl, c)}</strong>
                              {live.live_pnl_pct != null && (
                                <small style={{ display: 'block', fontSize: '11px' }}>
                                  {live.live_pnl_pct >= 0 ? '+' : ''}
                                  {live.live_pnl_pct}% live
                                </small>
                              )}
                            </>
                          ) : (
                            <strong>{t.result === 'open' ? 'Open' : formatMoney(t.pnl, c)}</strong>
                          )}
                        </td>
                        <td><strong>{formatMoney(t.balance_amount, c, { signed: false })}</strong></td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
                {filteredLedger.length > visibleLedger.length && (
                  <div className="pagination-bar" style={{ justifyContent: 'center' }}>
                    <button type="button" className="btn ghost btn-sm" onClick={handleShowMoreRows}>
                      Show more ({filteredLedger.length - visibleLedger.length} remaining)
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        <section className="widget span-1">
          <header className="widget-head">
            <div className="widget-title"><h2>Position Size Calculator</h2></div>
          </header>
          <div className="widget-body">
            <div className="form" style={{ gap: '10px' }}>
              <label>
                Direction
                <select
                  value={sizer.direction}
                  onChange={(e) => setSizer((s) => ({ ...s, direction: e.target.value }))}
                >
                  <option value="long">Long (Buy)</option>
                  <option value="short">Short (Sell)</option>
                </select>
              </label>
              <label>
                Entry Price ({c})
                <input
                  type="number"
                  step="any"
                  value={sizer.entryPrice}
                  onChange={(e) => setSizer((s) => ({ ...s, entryPrice: e.target.value }))}
                  placeholder="e.g. 64.50"
                />
              </label>
              <label>
                Stop Loss ({c})
                <input
                  type="number"
                  step="any"
                  value={sizer.stopLoss}
                  onChange={(e) => setSizer((s) => ({ ...s, stopLoss: e.target.value }))}
                  placeholder="e.g. 62.00"
                />
              </label>
            </div>

            {pos ? (
              <div className="sec-box" style={{ marginTop: '12px' }}>
                <div className="sec-row"><span>Recommended Qty</span><strong>{pos.qty} shares</strong></div>
                <div className="sec-row"><span>Invested Amount</span><strong>{formatMoney(pos.invested, c, { signed: false })}</strong></div>
                <div className="sec-row"><span>Actual Risk</span><strong className="loss">{formatMoney(pos.actualRisk, c, { signed: false })}</strong></div>
                <div className="sec-row"><span>Target (1:{preview.risk_reward_ratio})</span><strong className="win">{c}{pos.targetPrice}</strong></div>
                <div className="sec-row"><span>Potential Profit</span><strong className="win">+{formatMoney(pos.potentialReward, c, { signed: false })}</strong></div>
                <div className="sec-row">
                  <span>Constraint</span>
                  <span className="muted">
                    {pos.cappedBy === 'capital'
                      ? `Capped by ${formatMoney(preview.capital_per_trade, c, { signed: false })} slot limit`
                      : `Sized by ${formatMoney(preview.risk_per_trade, c, { signed: false })} risk limit`}
                  </span>
                </div>
              </div>
            ) : (
              <p className="muted small-txt" style={{ marginTop: '12px' }}>
                Enter entry price and stop loss to calculate exact share quantity respecting both your {formatMoney(preview.risk_per_trade, c, { signed: false })} risk and {formatMoney(preview.capital_per_trade, c, { signed: false })} slot cap.
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
});

export default CapitalPlan;
