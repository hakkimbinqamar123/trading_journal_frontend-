import { memo, useCallback, useMemo, useState } from 'react';
import { formatMoney } from '../../../shared';

export const CapitalAllocationChart = memo(function CapitalAllocationChart({
  plan,
  summary,
  capitalCurve,
  currency,
  chartType = 'pie',
}) {
  const c = currency || plan?.currency || '₹';
  const metrics = useMemo(() => {
    if (!plan || !summary) return null;
    const equity = Math.max(0, summary.current_equity);
    const deployed = Math.max(0, summary.deployed_capital);
    const available = Math.max(0, summary.available_balance);
    const total = Math.max(1, deployed + available);
    const r = 42;
    const circ = 2 * Math.PI * r;
    const depLen = (deployed / total) * circ;
    const availLen = (available / total) * circ;
    const deployedPct = Math.round((deployed / total) * 100);
    const rows = [
      { label: 'Available Balance', val: available, cls: 'win-bar' },
      { label: 'Deployed (Open)', val: deployed, cls: 'accent-bar' },
      { label: 'Open Risk', val: summary.open_risk || 0, cls: 'loss-bar' },
    ];
    const maxVal = Math.max(1, plan.initial_capital, ...rows.map((row) => row.val));
    return { equity, deployed, available, r, circ, depLen, availLen, deployedPct, rows, maxVal };
  }, [plan, summary]);

  if (!metrics) {
    return <div className="dash-empty">Configure your capital plan to view allocation.</div>;
  }

  const { equity, deployed, available, r, circ, depLen, availLen, deployedPct, rows, maxVal } = metrics;

  if (chartType === 'line') {
    return (
      <CapitalCurveChart
        capitalCurve={capitalCurve}
        initialCapital={plan.initial_capital}
        currency={c}
      />
    );
  }

  if (chartType === 'bar') {
    return (
      <div className="donut-layout">
        <ul className="rank-list">
          {rows.map((row) => (
            <li key={row.label} className="rank-item">
              <div className="rank-top">
                <span className="rank-name">{row.label}</span>
                <strong>{formatMoney(row.val, c, { signed: false })}</strong>
              </div>
              <div className="rank-bar-bg">
                <div
                  className={`rank-bar ${row.cls}`}
                  style={{ width: `${Math.min(100, Math.round((row.val / maxVal) * 100))}%` }}
                />
              </div>
            </li>
          ))}
        </ul>
        <div className="gross-box">
          <div className="gross-labels">
            <span>Initial: <strong>{formatMoney(plan.initial_capital, c, { signed: false })}</strong></span>
            <span>Slots: <strong>{summary.slots_used} / {plan.max_trades}</strong></span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="donut-layout">
      <div className="donut-row">
        <svg width="118" height="118" viewBox="0 0 118 118" className="donut-svg">
          <circle cx="59" cy="59" r={r} fill="none" stroke="var(--line)" strokeWidth="13" />
          {available > 0 && (
            <circle
              cx="59"
              cy="59"
              r={r}
              fill="none"
              stroke="var(--win)"
              strokeWidth="13"
              strokeDasharray={`${availLen} ${circ - availLen}`}
              transform="rotate(-90 59 59)"
            />
          )}
          {deployed > 0 && (
            <circle
              cx="59"
              cy="59"
              r={r}
              fill="none"
              stroke="var(--accent)"
              strokeWidth="13"
              strokeDasharray={`${depLen} ${circ - depLen}`}
              strokeDashoffset={-availLen}
              transform="rotate(-90 59 59)"
            />
          )}
          <text x="59" y="56" textAnchor="middle" className="donut-pct" style={{ fontSize: '17px' }}>
            {deployedPct}%
          </text>
          <text x="59" y="72" textAnchor="middle" className="donut-sub">
            Deployed
          </text>
        </svg>

        <div className="donut-legend">
          <div className="leg-item">
            <span className="dot win-dot" /> Available
            <strong>{formatMoney(summary.available_balance, c, { signed: false })}</strong>
          </div>
          <div className="leg-item">
            <span className="dot" style={{ background: 'var(--accent)' }} /> Deployed
            <strong>{formatMoney(deployed, c, { signed: false })}</strong>
          </div>
          <div className="leg-item">
            <span className="dot be-dot" /> Slots Used
            <strong>{summary.slots_used} / {plan.max_trades}</strong>
          </div>
        </div>
      </div>

      <div className="gross-box">
        <div className="gross-labels">
          <span>Initial: <strong>{formatMoney(plan.initial_capital, c, { signed: false })}</strong></span>
          <span>
            Current Equity:{' '}
            <strong className={equity >= plan.initial_capital ? 'win' : 'loss'}>
              {formatMoney(summary.current_equity, c, { signed: false })}
            </strong>
          </span>
        </div>
        <div className="gross-foot">
          <span>Open Risk: <strong className="loss">{formatMoney(summary.open_risk, c, { signed: false })}</strong></span>
          <span>Realized Net: <strong className={summary.realized_pnl >= 0 ? 'win' : 'loss'}>{formatMoney(summary.realized_pnl, c)}</strong></span>
        </div>
      </div>
    </div>
  );
});

export const CapitalCurveChart = memo(function CapitalCurveChart({
  capitalCurve,
  initialCapital,
  currency,
  area = false,
}) {
  const [hoverIdx, setHoverIdx] = useState(null);
  const clearHover = useCallback(() => setHoverIdx(null), []);

  const width = 660;
  const height = 210;
  const padL = 68;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const geometry = useMemo(() => {
    if (!capitalCurve || capitalCurve.length <= 1) return null;
    const vals = capitalCurve.map((p) => p.equity);
    let minVal = Math.min(initialCapital, ...vals);
    let maxVal = Math.max(initialCapital, ...vals);
    if (minVal === maxVal) {
      minVal -= 1000;
      maxVal += 1000;
    }
    const span = maxVal - minVal;
    const len = capitalCurve.length;
    const xAt = (i) => padL + (i / Math.max(1, len - 1)) * plotW;
    const yAt = (v) => padT + ((maxVal - v) / span) * plotH;
    const baseY = yAt(initialCapital);
    const pts = capitalCurve.map((pt, i) => ({
      ...pt,
      x: xAt(i),
      y: yAt(pt.equity),
    }));
    const linePoints = pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const areaPath =
      `M ${pts[0].x.toFixed(1)},${baseY.toFixed(1)} ` +
      pts.map((p) => `L ${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ') +
      ` L ${pts[len - 1].x.toFixed(1)},${baseY.toFixed(1)} Z`;
    const lastEquity = capitalCurve[len - 1].equity;
    const gridLines = [maxVal, initialCapital, minVal].map((tv) => ({ tv, y: yAt(tv) }));
    const hitW = plotW / Math.max(1, len);
    const hitHalf = plotW / Math.max(2, len * 2);
    return { pts, linePoints, areaPath, lastEquity, gridLines, hitW, hitHalf };
  }, [capitalCurve, initialCapital, plotW, plotH]);

  if (!geometry) {
    return (
      <div className="dash-empty">
        Close trades to plot your capital growth against your initial capital.
      </div>
    );
  }

  const { pts, linePoints, areaPath, lastEquity, gridLines, hitW, hitHalf } = geometry;
  const active = hoverIdx !== null ? capitalCurve[hoverIdx] : null;

  return (
    <div className="chart-wrap">
      <div className="chart-subbar">
        <span className="muted small-txt">Baseline: {formatMoney(initialCapital, currency, { signed: false })}</span>
        <span className={`chart-readout ${lastEquity >= initialCapital ? 'win' : 'loss'}`}>
          Equity: {formatMoney(lastEquity, currency, { signed: false })}
        </span>
      </div>
      <div className="svg-box" onMouseLeave={clearHover}>
        <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img" aria-label="Capital equity curve">
          {gridLines.map(({ tv, y }, idx) => (
            <g key={idx}>
              <line x1={padL} x2={width - padR} y1={y} y2={y} className={tv === initialCapital ? 'zero-line' : 'grid-line'} />
              <text x={padL - 8} y={y + 4} textAnchor="end" className="axis-label">
                {formatMoney(tv, currency, { signed: false })}
              </text>
            </g>
          ))}

          {area && (
            <path d={areaPath} className={lastEquity >= initialCapital ? 'area-win' : 'area-loss'} />
          )}

          <polyline
            fill="none"
            stroke={lastEquity >= initialCapital ? 'var(--win)' : 'var(--loss)'}
            strokeWidth="2.4"
            strokeLinejoin="round"
            strokeLinecap="round"
            points={linePoints}
          />

          {hoverIdx !== null && pts[hoverIdx] && (
            <line x1={pts[hoverIdx].x} x2={pts[hoverIdx].x} y1={padT} y2={padT + plotH} className="crosshair" />
          )}

          {pts.map((pt, i) => (
            <g key={pt.id ?? i}>
              {pt.id && (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={hoverIdx === i ? 5 : 3}
                  fill={pt.pnl >= 0 ? 'var(--win)' : 'var(--loss)'}
                  stroke="var(--surface)"
                  strokeWidth="1.5"
                />
              )}
              <rect
                x={pt.x - hitHalf}
                y={padT}
                width={hitW}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
              />
            </g>
          ))}
        </svg>

        {active && (
          <div
            className="chart-tooltip"
            style={{
              left: hoverIdx > capitalCurve.length * 0.65 ? 'auto' : `${Math.min(70, (hoverIdx / Math.max(1, capitalCurve.length - 1)) * 100)}%`,
              right: hoverIdx > capitalCurve.length * 0.65 ? `${Math.max(4, (1 - hoverIdx / Math.max(1, capitalCurve.length - 1)) * 100)}%` : 'auto',
            }}
          >
            <div className="tt-head">
              <strong>{active.symbol || 'Initial Capital'}</strong>
              {active.date && <span>{active.date}</span>}
            </div>
            <div>Balance: <strong>{formatMoney(active.equity, currency, { signed: false })}</strong></div>
            {active.id && (
              <div className={active.pnl >= 0 ? 'win' : 'loss'}>
                Trade P&amp;L: {formatMoney(active.pnl, currency)}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
});

export const RiskVsRewardChart = memo(function RiskVsRewardChart({
  plan,
  summary,
  capitalCurve,
  currency,
  chartType = 'bar',
}) {
  const c = currency || plan?.currency || '₹';
  const metrics = useMemo(() => {
    if (!plan || !summary) return null;
    const risk = plan.risk_per_trade || 0;
    const reward = plan.reward_per_trade || 0;
    const total = Math.max(1, risk + reward);
    const r = 42;
    const circ = 2 * Math.PI * r;
    const rewLen = (reward / total) * circ;
    const riskLen = (risk / total) * circ;
    const bars = [
      { label: 'Planned Risk / Trade', value: plan.risk_per_trade, cls: 'loss-bar' },
      { label: `Planned Target (1:${plan.risk_reward_ratio})`, value: plan.reward_per_trade, cls: 'win-bar' },
      { label: 'Actual Avg Loss', value: summary.actual_avg_loss || 0, cls: 'loss-bar' },
      { label: 'Actual Avg Win', value: summary.actual_avg_win || 0, cls: 'win-bar' },
    ];
    const maxVal = Math.max(1, ...bars.map((b) => b.value));
    return { risk, reward, r, circ, rewLen, riskLen, bars, maxVal };
  }, [plan, summary]);

  if (!metrics) return null;

  const { risk, reward, r, circ, rewLen, riskLen, bars, maxVal } = metrics;

  if (chartType === 'line' || chartType === 'area') {
    return (
      <CapitalCurveChart
        capitalCurve={capitalCurve}
        initialCapital={plan.initial_capital}
        currency={c}
        area={chartType === 'area'}
      />
    );
  }

  if (chartType === 'pie') {
    return (
      <div className="donut-layout">
        <div className="donut-row">
          <svg width="118" height="118" viewBox="0 0 118 118" className="donut-svg">
            <circle cx="59" cy="59" r={r} fill="none" stroke="var(--line)" strokeWidth="13" />
            <circle
              cx="59"
              cy="59"
              r={r}
              fill="none"
              stroke="var(--win)"
              strokeWidth="13"
              strokeDasharray={`${rewLen} ${circ - rewLen}`}
              transform="rotate(-90 59 59)"
            />
            <circle
              cx="59"
              cy="59"
              r={r}
              fill="none"
              stroke="var(--loss)"
              strokeWidth="13"
              strokeDasharray={`${riskLen} ${circ - riskLen}`}
              strokeDashoffset={-rewLen}
              transform="rotate(-90 59 59)"
            />
            <text x="59" y="56" textAnchor="middle" className="donut-pct" style={{ fontSize: '16px' }}>
              1:{plan.risk_reward_ratio}
            </text>
            <text x="59" y="72" textAnchor="middle" className="donut-sub">
              Target R:R
            </text>
          </svg>

          <div className="donut-legend">
            <div className="leg-item"><span className="dot win-dot" /> Target <strong>{formatMoney(reward, c, { signed: false })}</strong></div>
            <div className="leg-item"><span className="dot loss-dot" /> Risk <strong>{formatMoney(risk, c, { signed: false })}</strong></div>
            <div className="leg-item"><span className="dot be-dot" /> Actual R:R <strong>{summary.actual_rr !== null ? `1:${summary.actual_rr}` : '–'}</strong></div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rr-chart">
      <ul className="rank-list">
        {bars.map((b) => {
          const pct = Math.min(100, Math.round((b.value / maxVal) * 100));
          return (
            <li key={b.label} className="rank-item">
              <div className="rank-top">
                <span className="rank-name">{b.label}</span>
                <strong className="rank-pnl">{formatMoney(b.value, c, { signed: false })}</strong>
              </div>
              <div className="rank-bar-bg">
                <div className={`rank-bar ${b.cls}`} style={{ width: `${pct}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
      <div className="gross-foot" style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px solid var(--line)', fontSize: '13px' }}>
        <span>Target R:R: <strong>1:{plan.risk_reward_ratio}</strong></span>
        <span>Actual R:R: <strong>{summary.actual_rr !== null ? `1:${summary.actual_rr}` : '–'}</strong></span>
        <span>Breakeven WR: <strong>{plan.breakeven_win_rate ?? '–'}%</strong></span>
      </div>
    </div>
  );
});
