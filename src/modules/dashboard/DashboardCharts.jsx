import { useMemo, useState } from 'react';
import { formatMoney } from '../../core/formatters.js';

const CHART_PALETTE = [
  '#2f5d9e',
  '#1f7a5c',
  '#d97706',
  '#7c3aed',
  '#b8402f',
  '#0891b2',
  '#db2777',
  '#64748b',
];

function GenericPie({ slices, centerTitle, centerSub }) {
  const valid = slices.filter((s) => s.value > 0);
  if (!valid.length) return <div className="dash-empty">Not enough non-zero data for pie chart.</div>;
  const total = valid.reduce((acc, s) => acc + s.value, 0);
  const r = 42;
  const circ = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="donut-row">
      <svg width="118" height="118" viewBox="0 0 118 118" className="donut-svg">
        <circle cx="59" cy="59" r={r} fill="none" stroke="var(--line)" strokeWidth="13" />
        {valid.map((s, idx) => {
          const segLen = (s.value / total) * circ;
          const el = (
            <circle
              key={s.label + idx}
              cx="59"
              cy="59"
              r={r}
              fill="none"
              stroke={s.color || CHART_PALETTE[idx % CHART_PALETTE.length]}
              strokeWidth="13"
              strokeDasharray={`${segLen} ${circ - segLen}`}
              strokeDashoffset={-offset}
              transform="rotate(-90 59 59)"
            />
          );
          offset += segLen;
          return el;
        })}
        <text x="59" y="56" textAnchor="middle" className="donut-pct" style={{ fontSize: '15px' }}>
          {centerTitle}
        </text>
        <text x="59" y="72" textAnchor="middle" className="donut-sub">
          {centerSub}
        </text>
      </svg>

      <div className="donut-legend">
        {valid.slice(0, 6).map((s, idx) => (
          <div key={s.label + idx} className="leg-item">
            <span className="dot" style={{ background: s.color || CHART_PALETTE[idx % CHART_PALETTE.length] }} />
            <span className="leg-cat">{s.label}</span>
            <strong>{s.display ?? `${Math.round((s.value / total) * 100)}%`}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

export function EquityCurveChart({ data, currency, chartType = 'area', onOpenTrade }) {
  const [mode, setMode] = useState('equity'); // 'equity' | 'drawdown'
  const [hoverIdx, setHoverIdx] = useState(null);

  if (!data || data.length === 0) {
    return (
      <div className="dash-empty">
        Log closed trades with P&amp;L to plot your equity curve.
      </div>
    );
  }

  const width = 680;
  const height = 220;
  const padL = 58;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const series =
    chartType === 'bar'
      ? data.map((d) => ({
          label: d.date,
          value: mode === 'equity' ? d.cumulative_pnl : -d.drawdown,
          trade: d,
        }))
      : [
          { label: 'Start', value: 0, trade: null },
          ...data.map((d) => ({
            label: d.date,
            value: mode === 'equity' ? d.cumulative_pnl : -d.drawdown,
            trade: d,
          })),
        ];

  const values = series.map((s) => s.value);
  let minVal = Math.min(0, ...values);
  let maxVal = Math.max(0, ...values);
  if (minVal === maxVal) {
    minVal -= 10;
    maxVal += 10;
  }
  const span = maxVal - minVal;
  const xFor = (i) => padL + (i / Math.max(1, series.length - 1)) * plotW;
  const yFor = (v) => padT + ((maxVal - v) / span) * plotH;
  const zeroY = yFor(0);

  const linePoints = series.map((s, i) => `${xFor(i).toFixed(1)},${yFor(s.value).toFixed(1)}`).join(' ');
  const areaPath =
    `M ${xFor(0).toFixed(1)},${zeroY.toFixed(1)} ` +
    series.map((s, i) => `L ${xFor(i).toFixed(1)},${yFor(s.value).toFixed(1)}`).join(' ') +
    ` L ${xFor(series.length - 1).toFixed(1)},${zeroY.toFixed(1)} Z`;

  const lastVal = series[series.length - 1].value;
  const active = hoverIdx !== null ? series[hoverIdx] : null;
  const yTicks = [maxVal, (maxVal + minVal) / 2, minVal];
  const slotW = plotW / series.length;
  const barW = Math.max(4, Math.min(34, slotW * 0.68));

  return (
    <div className="chart-wrap">
      <div className="chart-subbar">
        <div className="seg">
          <button
            type="button"
            className={mode === 'equity' ? 'seg-btn on' : 'seg-btn'}
            onClick={() => setMode('equity')}
          >
            Cumulative P&amp;L
          </button>
          <button
            type="button"
            className={mode === 'drawdown' ? 'seg-btn on' : 'seg-btn'}
            onClick={() => setMode('drawdown')}
          >
            Drawdown
          </button>
        </div>
        <span className={`chart-readout ${lastVal >= 0 ? 'win' : 'loss'}`}>
          {mode === 'equity'
            ? `Current: ${formatMoney(lastVal, currency)}`
            : `Current DD: ${formatMoney(lastVal, currency)}`}
        </span>
      </div>

      <div className="svg-box" onMouseLeave={() => setHoverIdx(null)}>
        <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img" aria-label="Equity curve">
          <defs>
            <clipPath id="aboveZero">
              <rect x={padL} y={padT} width={plotW} height={Math.max(0, zeroY - padT)} />
            </clipPath>
            <clipPath id="belowZero">
              <rect x={padL} y={zeroY} width={plotW} height={Math.max(0, padT + plotH - zeroY)} />
            </clipPath>
          </defs>

          {yTicks.map((tv, idx) => {
            const y = yFor(tv);
            return (
              <g key={idx}>
                <line x1={padL} x2={width - padR} y1={y} y2={y} className="grid-line" />
                <text x={padL - 8} y={y + 4} textAnchor="end" className="axis-label">
                  {formatMoney(tv, currency, { signed: tv !== 0 })}
                </text>
              </g>
            );
          })}

          <line x1={padL} x2={width - padR} y1={zeroY} y2={zeroY} className="zero-line" />

          {chartType === 'bar' ? (
            series.map((s, i) => {
              const cx = padL + i * slotW + slotW / 2;
              const yVal = yFor(s.value);
              const barY = s.value >= 0 ? yVal : zeroY;
              const barH = Math.max(2, Math.abs(zeroY - yVal));
              const isHovered = hoverIdx === i;
              return (
                <g key={i}>
                  <rect
                    x={cx - barW / 2}
                    y={barY}
                    width={barW}
                    height={barH}
                    rx="2.5"
                    fill={s.value >= 0 ? 'var(--win)' : 'var(--loss)'}
                    opacity={hoverIdx === null || isHovered ? 1 : 0.45}
                    style={{ cursor: 'pointer' }}
                  />
                  <rect
                    x={padL + i * slotW}
                    y={padT}
                    width={slotW}
                    height={plotH}
                    fill="transparent"
                    style={{ cursor: 'pointer' }}
                    onMouseEnter={() => setHoverIdx(i)}
                    onClick={() => s.trade && onOpenTrade?.(s.trade.id)}
                  />
                </g>
              );
            })
          ) : (
            <>
              {chartType === 'area' && (
                mode === 'equity' ? (
                  <>
                    <path d={areaPath} className="area-win" clipPath="url(#aboveZero)" />
                    <path d={areaPath} className="area-loss" clipPath="url(#belowZero)" />
                  </>
                ) : (
                  <path d={areaPath} className="area-loss" />
                )
              )}
              <polyline
                fill="none"
                stroke={mode === 'drawdown' ? 'var(--loss)' : lastVal >= 0 ? 'var(--win)' : 'var(--loss)'}
                strokeWidth="2.4"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={linePoints}
              />
              {hoverIdx !== null && (
                <line
                  x1={xFor(hoverIdx)}
                  x2={xFor(hoverIdx)}
                  y1={padT}
                  y2={padT + plotH}
                  className="crosshair"
                />
              )}
              {series.map((s, i) => {
                const cx = xFor(i);
                const cy = yFor(s.value);
                const isActive = hoverIdx === i;
                return (
                  <g key={i}>
                    {s.trade && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isActive ? 5.5 : series.length <= 24 ? 3.2 : 0}
                        fill={s.trade.pnl >= 0 ? 'var(--win)' : 'var(--loss)'}
                        stroke="var(--surface)"
                        strokeWidth="1.5"
                        style={{ cursor: 'pointer' }}
                      />
                    )}
                    <rect
                      x={cx - plotW / Math.max(2, series.length * 2)}
                      y={padT}
                      width={plotW / Math.max(1, series.length)}
                      height={plotH}
                      fill="transparent"
                      style={{ cursor: s.trade ? 'pointer' : 'default' }}
                      onMouseEnter={() => setHoverIdx(i)}
                      onClick={() => s.trade && onOpenTrade?.(s.trade.id)}
                    />
                  </g>
                );
              })}
            </>
          )}

          <text x={padL} y={height - 6} className="axis-label">
            {data[0]?.date}
          </text>
          {data.length > 1 && (
            <text x={width - padR} y={height - 6} textAnchor="end" className="axis-label">
              {data[data.length - 1]?.date}
            </text>
          )}
        </svg>

        {active && active.trade && (
          <div
            className="chart-tooltip"
            style={{
              left: hoverIdx > series.length * 0.65 ? 'auto' : `${Math.min(72, (hoverIdx / Math.max(1, series.length - 1)) * 100)}%`,
              right: hoverIdx > series.length * 0.65 ? `${Math.max(4, (1 - hoverIdx / Math.max(1, series.length - 1)) * 100)}%` : 'auto',
            }}
          >
            <div className="tt-head">
              <strong>{active.trade.symbol}</strong>
              <span>{active.trade.traded_at.slice(0, 16)}</span>
            </div>
            <div>
              Trade P&amp;L:{' '}
              <strong className={active.trade.pnl >= 0 ? 'win' : 'loss'}>
                {formatMoney(active.trade.pnl, currency)}
              </strong>
            </div>
            <div>
              Cumulative:{' '}
              <strong className={active.trade.cumulative_pnl >= 0 ? 'win' : 'loss'}>
                {formatMoney(active.trade.cumulative_pnl, currency)}
              </strong>
            </div>
            {active.trade.drawdown > 0 && (
              <div className="muted">Drawdown: -{formatMoney(active.trade.drawdown, currency, { signed: false })}</div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function PnlBarChart({ dailyPnl, monthlyPnl, equityCurve, currency, chartType = 'bar', onOpenTrade }) {
  const [period, setPeriod] = useState('daily'); // 'daily' | 'monthly' | 'trade'
  const [hoverIdx, setHoverIdx] = useState(null);

  const items = useMemo(() => {
    if (period === 'monthly') {
      return (monthlyPnl || []).map((m) => ({
        label: m.month,
        pnl: m.pnl,
        meta: `${m.trades} trade${m.trades === 1 ? '' : 's'} (${m.wins}W / ${m.losses}L)`,
      }));
    }
    if (period === 'trade') {
      return (equityCurve || []).slice(-30).map((t) => ({
        id: t.id,
        label: t.symbol,
        subLabel: t.date,
        pnl: t.pnl,
        meta: `${t.direction.toUpperCase()} · ${t.traded_at.slice(0, 16)}`,
      }));
    }
    return (dailyPnl || []).slice(-30).map((d) => ({
      label: d.date.slice(5),
      fullLabel: d.date,
      pnl: d.pnl,
      meta: `${d.trades} trade${d.trades === 1 ? '' : 's'} (${d.wins}W / ${d.losses}L)`,
    }));
  }, [period, dailyPnl, monthlyPnl, equityCurve]);

  if (!items.length) {
    return <div className="dash-empty">No closed trades yet to compare profit &amp; loss periods.</div>;
  }

  if (chartType === 'pie') {
    const posItems = items.filter((i) => i.pnl > 0);
    const negItems = items.filter((i) => i.pnl < 0);
    const posSum = posItems.reduce((a, i) => a + i.pnl, 0);
    const negSum = negItems.reduce((a, i) => a + Math.abs(i.pnl), 0);
    const net = posSum - negSum;
    return (
      <div className="chart-wrap">
        <div className="chart-subbar">
          <div className="seg">
            {[
              ['daily', 'Daily'],
              ['monthly', 'Monthly'],
              ['trade', 'Last 30 Trades'],
            ].map(([k, label]) => (
              <button
                key={k}
                type="button"
                className={period === k ? 'seg-btn on' : 'seg-btn'}
                onClick={() => { setPeriod(k); setHoverIdx(null); }}
              >
                {label}
              </button>
            ))}
          </div>
          <span className={net >= 0 ? 'win small-txt' : 'loss small-txt'}><strong>Net: {formatMoney(net, currency)}</strong></span>
        </div>
        <GenericPie
          slices={[
            { label: `Winning (${posItems.length})`, value: posSum, color: 'var(--win)', display: `+${formatMoney(posSum, currency, { signed: false })}` },
            { label: `Losing (${negItems.length})`, value: negSum, color: 'var(--loss)', display: `-${formatMoney(negSum, currency, { signed: false })}` },
          ]}
          centerTitle={`${items.length}`}
          centerSub={period === 'trade' ? 'Trades' : 'Periods'}
        />
      </div>
    );
  }

  const width = 680;
  const height = 210;
  const padL = 58;
  const padR = 14;
  const padT = 16;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const vals = items.map((i) => i.pnl);
  let minVal = Math.min(0, ...vals);
  let maxVal = Math.max(0, ...vals);
  if (minVal === maxVal) {
    minVal -= 10;
    maxVal += 10;
  }
  const span = maxVal - minVal;
  const yFor = (v) => padT + ((maxVal - v) / span) * plotH;
  const zeroY = yFor(0);
  const slotW = plotW / items.length;
  const barW = Math.max(4, Math.min(34, slotW * 0.68));
  const xForPoint = (i) => (items.length === 1 ? padL + plotW / 2 : padL + (i / (items.length - 1)) * plotW);
  const linePoints = items.map((it, i) => `${xForPoint(i).toFixed(1)},${yFor(it.pnl).toFixed(1)}`).join(' ');
  const areaPath =
    `M ${xForPoint(0).toFixed(1)},${zeroY.toFixed(1)} ` +
    items.map((it, i) => `L ${xForPoint(i).toFixed(1)},${yFor(it.pnl).toFixed(1)}`).join(' ') +
    ` L ${xForPoint(items.length - 1).toFixed(1)},${zeroY.toFixed(1)} Z`;
  const active = hoverIdx !== null ? items[hoverIdx] : null;

  return (
    <div className="chart-wrap">
      <div className="chart-subbar">
        <div className="seg">
          {[
            ['daily', 'Daily'],
            ['monthly', 'Monthly'],
            ['trade', 'Last 30 Trades'],
          ].map(([k, label]) => (
            <button
              key={k}
              type="button"
              className={period === k ? 'seg-btn on' : 'seg-btn'}
              onClick={() => { setPeriod(k); setHoverIdx(null); }}
            >
              {label}
            </button>
          ))}
        </div>
        <span className="muted small-txt">{items.length} {period === 'trade' ? 'trade' : 'period'}{items.length === 1 ? '' : 's'}</span>
      </div>

      <div className="svg-box" onMouseLeave={() => setHoverIdx(null)}>
        <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img" aria-label="Profit and loss chart">
          <defs>
            <clipPath id="pnlAboveZero">
              <rect x={padL} y={padT} width={plotW} height={Math.max(0, zeroY - padT)} />
            </clipPath>
            <clipPath id="pnlBelowZero">
              <rect x={padL} y={zeroY} width={plotW} height={Math.max(0, padT + plotH - zeroY)} />
            </clipPath>
          </defs>

          {[maxVal, 0, minVal].map((tv, idx) => {
            const y = yFor(tv);
            return (
              <g key={idx}>
                <line
                  x1={padL}
                  x2={width - padR}
                  y1={y}
                  y2={y}
                  className={tv === 0 ? 'zero-line' : 'grid-line'}
                />
                <text x={padL - 8} y={y + 4} textAnchor="end" className="axis-label">
                  {formatMoney(tv, currency, { signed: tv !== 0 })}
                </text>
              </g>
            );
          })}

          {chartType === 'line' || chartType === 'area' ? (
            <>
              {chartType === 'area' && (
                <>
                  <path d={areaPath} className="area-win" clipPath="url(#pnlAboveZero)" />
                  <path d={areaPath} className="area-loss" clipPath="url(#pnlBelowZero)" />
                </>
              )}
              <polyline
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2.3"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={linePoints}
              />
              {items.map((item, i) => {
                const cx = xForPoint(i);
                const cy = yFor(item.pnl);
                return (
                  <g key={i}>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={hoverIdx === i ? 5.5 : 3.5}
                      fill={item.pnl >= 0 ? 'var(--win)' : 'var(--loss)'}
                      stroke="var(--surface)"
                      strokeWidth="1.5"
                    />
                    <rect
                      x={cx - plotW / Math.max(2, items.length * 2)}
                      y={padT}
                      width={plotW / Math.max(1, items.length)}
                      height={plotH}
                      fill="transparent"
                      style={{ cursor: item.id ? 'pointer' : 'default' }}
                      onMouseEnter={() => setHoverIdx(i)}
                      onClick={() => item.id && onOpenTrade?.(item.id)}
                    />
                    {(items.length <= 10 || i === 0 || i === items.length - 1 || i % Math.ceil(items.length / 6) === 0) && (
                      <text x={cx} y={height - 6} textAnchor="middle" className="axis-label">
                        {item.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </>
          ) : (
            items.map((item, i) => {
              const cx = padL + i * slotW + slotW / 2;
              const yVal = yFor(item.pnl);
              const barY = item.pnl >= 0 ? yVal : zeroY;
              const barH = Math.max(2, Math.abs(zeroY - yVal));
              const isHovered = hoverIdx === i;
              return (
                <g key={i}>
                  <rect
                    x={cx - barW / 2}
                    y={barY}
                    width={barW}
                    height={barH}
                    rx="2.5"
                    fill={item.pnl >= 0 ? 'var(--win)' : 'var(--loss)'}
                    opacity={hoverIdx === null || isHovered ? 1 : 0.45}
                    style={{ cursor: item.id ? 'pointer' : 'default' }}
                  />
                  <rect
                    x={padL + i * slotW}
                    y={padT}
                    width={slotW}
                    height={plotH}
                    fill="transparent"
                    style={{ cursor: item.id ? 'pointer' : 'default' }}
                    onMouseEnter={() => setHoverIdx(i)}
                    onClick={() => item.id && onOpenTrade?.(item.id)}
                  />
                  {(items.length <= 10 || i === 0 || i === items.length - 1 || i % Math.ceil(items.length / 6) === 0) && (
                    <text x={cx} y={height - 6} textAnchor="middle" className="axis-label">
                      {item.label}
                    </text>
                  )}
                </g>
              );
            })
          )}
        </svg>

        {active && (
          <div
            className="chart-tooltip"
            style={{
              left: hoverIdx > items.length * 0.65 ? 'auto' : `${Math.min(72, ((hoverIdx + 0.5) / items.length) * 100)}%`,
              right: hoverIdx > items.length * 0.65 ? `${Math.max(4, (1 - (hoverIdx + 0.5) / items.length) * 100)}%` : 'auto',
            }}
          >
            <div className="tt-head">
              <strong>{active.fullLabel || active.label}</strong>
              {active.subLabel && <span>{active.subLabel}</span>}
            </div>
            <div className={active.pnl >= 0 ? 'win' : 'loss'}>
              <strong>{formatMoney(active.pnl, currency)}</strong>
            </div>
            <div className="muted">{active.meta}</div>
          </div>
        )}
      </div>
    </div>
  );
}

export function WinLossDonut({ overall, currency, chartType = 'pie' }) {
  if (!overall || overall.closed_trades === 0) {
    return <div className="dash-empty">Close at least one trade to view win/loss breakdown.</div>;
  }
  const { wins, losses, breakevens, win_rate, gross_profit, gross_loss, profit_factor, expectancy } = overall;
  const total = wins + losses + breakevens;
  const r = 42;
  const circ = 2 * Math.PI * r;
  const winLen = (wins / total) * circ;
  const lossLen = (losses / total) * circ;
  const beLen = (breakevens / total) * circ;

  const grossTotal = gross_profit + gross_loss;
  const gpPct = grossTotal > 0 ? (gross_profit / grossTotal) * 100 : 50;

  if (chartType === 'bar') {
    const maxCnt = Math.max(1, wins, losses, breakevens);
    const rows = [
      { label: 'Wins', val: wins, cls: 'win-bar' },
      { label: 'Losses', val: losses, cls: 'loss-bar' },
      { label: 'Breakeven', val: breakevens, cls: 'accent-bar' },
    ];
    return (
      <div className="donut-layout">
        <ul className="rank-list">
          {rows.map((row) => (
            <li key={row.label} className="rank-item">
              <div className="rank-top">
                <span className="rank-name">{row.label}</span>
                <strong>{row.val} ({Math.round((row.val / total) * 100)}%)</strong>
              </div>
              <div className="rank-bar-bg">
                <div className={`rank-bar ${row.cls}`} style={{ width: `${Math.round((row.val / maxCnt) * 100)}%` }} />
              </div>
            </li>
          ))}
        </ul>
        <div className="gross-box">
          <div className="gross-labels">
            <span className="win">Gross Profit: +{formatMoney(gross_profit, currency, { signed: false })}</span>
            <span className="loss">Gross Loss: -{formatMoney(gross_loss, currency, { signed: false })}</span>
          </div>
          <div className="gross-track">
            <div className="gross-win" style={{ width: `${gpPct}%` }} />
            <div className="gross-loss" style={{ width: `${100 - gpPct}%` }} />
          </div>
          <div className="gross-foot">
            <span>Profit Factor: <strong>{profit_factor ?? (gross_profit > 0 ? '∞' : '–')}</strong></span>
            <span>Expectancy: <strong className={(expectancy ?? 0) >= 0 ? 'win' : 'loss'}>{formatMoney(expectancy, currency)}</strong></span>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="donut-layout">
      <div className="donut-row">
        <svg width="116" height="116" viewBox="0 0 116 116" className="donut-svg">
          <circle cx="58" cy="58" r={r} fill="none" stroke="var(--line)" strokeWidth="12" />
          {wins > 0 && (
            <circle
              cx="58"
              cy="58"
              r={r}
              fill="none"
              stroke="var(--win)"
              strokeWidth="12"
              strokeDasharray={`${winLen} ${circ - winLen}`}
              transform="rotate(-90 58 58)"
            />
          )}
          {losses > 0 && (
            <circle
              cx="58"
              cy="58"
              r={r}
              fill="none"
              stroke="var(--loss)"
              strokeWidth="12"
              strokeDasharray={`${lossLen} ${circ - lossLen}`}
              strokeDashoffset={-winLen}
              transform="rotate(-90 58 58)"
            />
          )}
          {breakevens > 0 && (
            <circle
              cx="58"
              cy="58"
              r={r}
              fill="none"
              stroke="var(--muted)"
              strokeWidth="12"
              strokeDasharray={`${beLen} ${circ - beLen}`}
              strokeDashoffset={-(winLen + lossLen)}
              transform="rotate(-90 58 58)"
            />
          )}
          <text x="58" y="55" textAnchor="middle" className="donut-pct">
            {win_rate === null ? '–' : `${win_rate}%`}
          </text>
          <text x="58" y="71" textAnchor="middle" className="donut-sub">
            Win Rate
          </text>
        </svg>

        <div className="donut-legend">
          <div className="leg-item"><span className="dot win-dot" /> Wins <strong>{wins}</strong></div>
          <div className="leg-item"><span className="dot loss-dot" /> Losses <strong>{losses}</strong></div>
          <div className="leg-item"><span className="dot be-dot" /> Breakeven <strong>{breakevens}</strong></div>
        </div>
      </div>

      <div className="gross-box">
        <div className="gross-labels">
          <span className="win">Gross Profit: +{formatMoney(gross_profit, currency, { signed: false })}</span>
          <span className="loss">Gross Loss: -{formatMoney(gross_loss, currency, { signed: false })}</span>
        </div>
        <div className="gross-track">
          <div className="gross-win" style={{ width: `${gpPct}%` }} />
          <div className="gross-loss" style={{ width: `${100 - gpPct}%` }} />
        </div>
        <div className="gross-foot">
          <span>Profit Factor: <strong>{profit_factor ?? (gross_profit > 0 ? '∞' : '–')}</strong></span>
          <span>Expectancy: <strong className={(expectancy ?? 0) >= 0 ? 'win' : 'loss'}>{formatMoney(expectancy, currency)}</strong></span>
        </div>
      </div>
    </div>
  );
}

export function PnlCalendar({ dailyPnl, equityCurve, currency, onOpenTrade }) {
  const latestDate = dailyPnl?.length ? dailyPnl[dailyPnl.length - 1].date : new Date().toISOString().slice(0, 10);
  const [cursor, setCursor] = useState(() => {
    const [y, m] = latestDate.split('-').map(Number);
    return { year: y, month: m - 1 };
  });
  const [selectedDay, setSelectedDay] = useState(null);

  const dayMap = useMemo(() => {
    const m = new Map();
    for (const d of dailyPnl || []) m.set(d.date, d);
    return m;
  }, [dailyPnl]);

  const tradesByDay = useMemo(() => {
    const m = new Map();
    for (const t of equityCurve || []) {
      if (!m.has(t.date)) m.set(t.date, []);
      m.get(t.date).push(t);
    }
    return m;
  }, [equityCurve]);

  const maxAbs = useMemo(() => {
    let mx = 0;
    for (const d of dailyPnl || []) mx = Math.max(mx, Math.abs(d.pnl));
    return mx || 1;
  }, [dailyPnl]);

  const firstDay = new Date(cursor.year, cursor.month, 1);
  const daysInMonth = new Date(cursor.year, cursor.month + 1, 0).getDate();
  const startOffset = firstDay.getDay();
  const monthPrefix = `${cursor.year}-${String(cursor.month + 1).padStart(2, '0')}`;
  const monthLabel = firstDay.toLocaleString(undefined, { month: 'long', year: 'numeric' });

  let monthTotal = 0;
  let monthTrades = 0;
  for (const d of dailyPnl || []) {
    if (d.date.startsWith(monthPrefix)) {
      monthTotal += d.pnl;
      monthTrades += d.trades;
    }
  }

  const cells = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let day = 1; day <= daysInMonth; day++) {
    const iso = `${monthPrefix}-${String(day).padStart(2, '0')}`;
    cells.push({ day, iso, stats: dayMap.get(iso) || null });
  }

  const shiftMonth = (delta) => {
    const next = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() });
    setSelectedDay(null);
  };

  const selectedTrades = selectedDay ? tradesByDay.get(selectedDay) || [] : [];

  return (
    <div className="cal-wrap">
      <div className="cal-head">
        <div className="cal-nav">
          <button type="button" className="icon-btn" onClick={() => shiftMonth(-1)} aria-label="Previous month">‹</button>
          <strong>{monthLabel}</strong>
          <button type="button" className="icon-btn" onClick={() => shiftMonth(1)} aria-label="Next month">›</button>
        </div>
        <div className="cal-month-sum">
          <span className={monthTotal >= 0 ? 'win' : 'loss'}>
            <strong>{formatMoney(monthTotal, currency)}</strong>
          </span>
          <span className="muted">({monthTrades} trades)</span>
        </div>
      </div>

      <div className="cal-grid cal-weekdays">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((w) => (
          <div key={w} className="cal-wd">{w}</div>
        ))}
      </div>

      <div className="cal-grid">
        {cells.map((c, idx) => {
          if (!c) return <div key={`empty-${idx}`} className="cal-cell empty" />;
          const s = c.stats;
          const intensity = s ? Math.min(0.95, 0.22 + (Math.abs(s.pnl) / maxAbs) * 0.73) : 0;
          const cls = s ? (s.pnl > 0 ? 'cal-win' : s.pnl < 0 ? 'cal-loss' : 'cal-be') : '';
          const isSel = selectedDay === c.iso;
          return (
            <button
              key={c.iso}
              type="button"
              className={`cal-cell ${cls} ${isSel ? 'selected' : ''}`}
              style={s && s.pnl !== 0 ? { '--cell-alpha': intensity.toFixed(2) } : undefined}
              onClick={() => setSelectedDay(s ? (isSel ? null : c.iso) : null)}
              disabled={!s}
              title={s ? `${c.iso}: ${formatMoney(s.pnl, currency)} (${s.trades} trades)` : c.iso}
            >
              <span className="cal-day">{c.day}</span>
              {s && (
                <>
                  <span className="cal-pnl">{formatMoney(s.pnl, currency)}</span>
                  <span className="cal-cnt">{s.trades}t</span>
                </>
              )}
            </button>
          );
        })}
      </div>

      {selectedDay && selectedTrades.length > 0 && (
        <div className="cal-detail">
          <div className="cal-detail-head">
            <strong>{selectedDay}</strong>
            <button type="button" className="link-sm" onClick={() => setSelectedDay(null)}>Close</button>
          </div>
          <div className="cal-trades">
            {selectedTrades.map((t) => (
              <button key={t.id} type="button" className="cal-trade-pill" onClick={() => onOpenTrade?.(t.id)}>
                <span><strong>{t.symbol}</strong> {t.direction}</span>
                <span className={t.pnl >= 0 ? 'win' : 'loss'}>{formatMoney(t.pnl, currency)}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function RankedBreakdownList({ items, labelKey, currency, chartType = 'bar', emptyText }) {
  if (!items || items.length === 0) {
    return <div className="dash-empty">{emptyText}</div>;
  }

  if (chartType === 'pie') {
    const slices = items.slice(0, 7).map((item, idx) => ({
      label: item[labelKey],
      value: Math.max(0.01, Math.abs(item.total_pnl) || item.total),
      color: CHART_PALETTE[idx % CHART_PALETTE.length],
      display: formatMoney(item.total_pnl, currency),
    }));
    const net = items.reduce((acc, i) => acc + i.total_pnl, 0);
    return (
      <GenericPie
        slices={slices}
        centerTitle={formatMoney(net, currency)}
        centerSub="Net P&L"
      />
    );
  }

  const maxAbs = Math.max(1, ...items.map((i) => Math.abs(i.total_pnl)));

  return (
    <ul className="rank-list">
      {items.slice(0, 8).map((item) => {
        const name = item[labelKey];
        const pct = Math.min(100, Math.round((Math.abs(item.total_pnl) / maxAbs) * 100));
        return (
          <li key={name} className="rank-item">
            <div className="rank-top">
              <span className="rank-name">{name}</span>
              <span className={item.total_pnl >= 0 ? 'win rank-pnl' : 'loss rank-pnl'}>
                {formatMoney(item.total_pnl, currency)}
              </span>
            </div>
            <div className="rank-bar-bg">
              <div
                className={item.total_pnl >= 0 ? 'rank-bar win-bar' : 'rank-bar loss-bar'}
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="rank-meta">
              <span>{item.total} trade{item.total === 1 ? '' : 's'} ({item.wins}W / {item.losses}L)</span>
              <span>WR: {item.win_rate === null ? '–' : `${item.win_rate}%`}</span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
