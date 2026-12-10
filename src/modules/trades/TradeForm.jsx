import { useEffect, useRef, useState } from 'react';
import { formatMoney, imageUrl } from '../../core/formatters.js';
import { checkTradingDate } from '../../core/indianMarket.js';
import { capitalService, computePositionSize } from '../capital/capital.service.js';
import {
  EXCHANGES,
  SEGMENTS,
  createEmptyTradeForm,
  deriveTradeNumbers,
  mapTradeToFormState,
  mergeExtractedIntoForm,
  tradesService,
  validateManualTradeFields,
} from './trades.service.js';

export default function TradeForm({ tradeId, currency = '₹', onSaved, onCancel }) {
  const [f, setF] = useState(createEmptyTradeForm);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [plan, setPlan] = useState(null);
  const [capitalSummary, setCapitalSummary] = useState(null);
  const [runAi, setRunAi] = useState(true);
  const [autoFillOnSave, setAutoFillOnSave] = useState(true);
  const [extracting, setExtracting] = useState(false);
  const [extractNote, setExtractNote] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const manualOverrides = useRef(new Set());

  const COMPUTED_DRIVERS = new Set([
    'entry_price',
    'exit_price',
    'stop_loss',
    'take_profit',
    'position_size',
    'direction',
    'status',
  ]);
  const COMPUTED_TARGETS = ['invested_amount', 'risk_amount', 'risk_reward_ratio', 'balance_amount', 'pnl'];

  useEffect(() => {
    capitalService
      .getOverview()
      .then((res) => {
        setPlan(res.plan);
        setCapitalSummary(res.summary);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    manualOverrides.current = new Set();
    if (!tradeId) return;
    tradesService
      .get(tradeId)
      .then((t) => {
        setF(mapTradeToFormState(t));
        setPreview(imageUrl(t.screenshot_path));
      })
      .catch((e) => setError(e.message));
  }, [tradeId]);

  const set = (k) => (e) => {
    const val = e.target.value;
    if (COMPUTED_TARGETS.includes(k)) {
      if (val === '') manualOverrides.current.delete(k);
      else manualOverrides.current.add(k);
    }
    setF((p) => {
      const next = { ...p, [k]: val };
      if (COMPUTED_DRIVERS.has(k)) {
        for (const target of COMPUTED_TARGETS) {
          if (!manualOverrides.current.has(target)) next[target] = '';
        }
      }
      return next;
    });
  };

  function pick(e) {
    const picked = e.target.files?.[0];
    if (!picked) return;
    setFile(picked);
    setPreview(URL.createObjectURL(picked));
    setExtractNote('');
  }

  useEffect(() => {
    const onPaste = (e) => {
      const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
      if (!item) return;
      const blob = item.getAsFile();
      const pasted = new File([blob], 'pasted.png', { type: blob.type });
      setFile(pasted);
      setPreview(URL.createObjectURL(pasted));
      setExtractNote('');
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  async function autoFillFromScreenshot() {
    if (!file) {
      setError('Upload or paste a chart screenshot first to auto-fill.');
      return;
    }
    setExtracting(true);
    setError('');
    setExtractNote('');
    try {
      const extracted = await tradesService.extractFromScreenshot(file);
      const filledKeys = Object.keys(extracted).filter((k) => f[k] === '' && extracted[k] !== null && extracted[k] !== undefined);
      setF((prev) => mergeExtractedIntoForm(prev, extracted));
      setExtractNote(
        filledKeys.length
          ? `AI filled ${filledKeys.length} missing field${filledKeys.length === 1 ? '' : 's'} from screenshot.`
          : 'Screenshot scanned. No additional blank fields were detected.'
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setExtracting(false);
    }
  }

  function applyPlanSizing() {
    if (!plan) return;
    const pos = computePositionSize({
      entryPrice: f.entry_price,
      stopLoss: f.stop_loss,
      riskPerTrade: plan.risk_per_trade,
      maxCapitalPerTrade: plan.capital_per_trade,
      rrRatio: plan.risk_reward_ratio,
      direction: f.direction,
    });
    if (!pos) {
      setError('Enter Entry price and Stop loss first to auto-size from your Capital Plan.');
      return;
    }
    setError('');
    setF((prev) => ({
      ...prev,
      position_size: String(pos.qty),
      invested_amount: String(pos.invested),
      risk_amount: String(pos.actualRisk),
      take_profit: prev.take_profit || String(pos.targetPrice),
      risk_reward_ratio: prev.risk_reward_ratio || `1:${plan.risk_reward_ratio}`,
    }));
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    const validationErr = validateManualTradeFields(f);
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setBusy('Saving…');
    try {
      const res = tradeId
        ? await tradesService.update(tradeId, f, file, { autoFill: autoFillOnSave, runAi })
        : await tradesService.create(f, file, { autoFill: autoFillOnSave, runAi });
      onSaved(res);
    } catch (err) {
      setError(err.message);
      setBusy('');
    }
  }

  const derived = deriveTradeNumbers(f, capitalSummary, plan?.initial_capital);
  const dateInfo = checkTradingDate(f.traded_at);
  const c = plan?.currency || currency || '₹';
  const isOpen = f.status === 'open';

  return (
    <form className="form" onSubmit={submit}>
      <h1>{tradeId ? 'Edit trade' : 'Log a trade'}</h1>

      <label className="drop">
        {preview ? <img src={preview} alt="Chart screenshot preview" /> : (
          <span>Choose a chart / order screenshot, or paste one with Ctrl/Cmd+V</span>
        )}
        <input type="file" accept="image/png,image/jpeg,image/webp" onChange={pick} />
      </label>

      {file && (
        <div className="ai-extract-bar">
          <button
            type="button"
            className="btn"
            onClick={autoFillFromScreenshot}
            disabled={extracting || !!busy}
          >
            {extracting ? 'Reading screenshot…' : 'AI Auto-fill empty fields from screenshot'}
          </button>
          {extractNote && <span className="muted small-txt">{extractNote}</span>}
        </div>
      )}

      {dateInfo && !dateInfo.isOpenDay && (
        <div className="holiday-banner">
          <strong>Market Notice:</strong> {dateInfo.label} ({f.traded_at.slice(0, 10)})
        </div>
      )}

      <div className="grid">
        <label>
          Exchange
          <select value={f.exchange} onChange={set('exchange')}>
            {EXCHANGES.map((ex) => (
              <option key={ex} value={ex}>{ex}</option>
            ))}
          </select>
        </label>
        <label>
          Symbol
          <input
            required={!file || !autoFillOnSave}
            value={f.symbol}
            onChange={set('symbol')}
            placeholder="SUZLON, RELIANCE, TCS…"
          />
        </label>
        <label>
          Segment
          <select value={f.segment} onChange={set('segment')}>
            {SEGMENTS.map((seg) => (
              <option key={seg} value={seg}>{seg}</option>
            ))}
          </select>
        </label>
        <label>
          Trade Status
          <div className="seg" role="group" aria-label="Trade status" style={{ width: '100%' }}>
            <button
              type="button"
              style={{ flex: 1 }}
              className={isOpen ? 'seg-btn on' : 'seg-btn'}
              onClick={() => setF((p) => ({ ...p, status: 'open', pnl: '', exit_price: '' }))}
            >
              Open
            </button>
            <button
              type="button"
              style={{ flex: 1 }}
              className={!isOpen ? 'seg-btn on' : 'seg-btn'}
              onClick={() => setF((p) => ({ ...p, status: 'closed' }))}
            >
              Closed
            </button>
          </div>
        </label>
        <label>
          Direction
          <select value={f.direction} onChange={set('direction')}>
            <option value="long">Long (Buy)</option>
            <option value="short">Short (Sell)</option>
          </select>
        </label>
        <label>
          Timeframe
          <input value={f.timeframe} onChange={set('timeframe')} placeholder="15m, 1h, 1D" />
        </label>
        <label>
          Buy / Entry Date &amp; Time (IST) *
          <input type="datetime-local" required value={f.traded_at} onChange={set('traded_at')} />
        </label>
        <label>
          Sell Date &amp; Time (IST)
          <input type="datetime-local" value={f.sell_at} onChange={set('sell_at')} />
        </label>
        <label>
          Entry Price ({c}) *
          <input
            type="number"
            step="any"
            min="0.000001"
            required
            value={f.entry_price}
            onChange={set('entry_price')}
            placeholder="Required"
          />
        </label>
        <label>
          Exit Price ({c}) {!isOpen ? '*' : ''}
          <input
            type="number"
            step="any"
            min="0.000001"
            required={!isOpen}
            disabled={isOpen}
            value={isOpen ? '' : f.exit_price}
            onChange={set('exit_price')}
            placeholder={isOpen ? 'Enter after closing trade' : 'Required'}
          />
        </label>
        <label>
          Stop Loss ({c})
          <input
            type="number"
            step="any"
            min="0.000001"
            value={f.stop_loss}
            onChange={set('stop_loss')}
            placeholder="Optional"
          />
        </label>
        <label>
          Target Price ({c})
          <input
            type="number"
            step="any"
            min="0.000001"
            value={f.take_profit}
            onChange={set('take_profit')}
            placeholder="Optional"
          />
        </label>
        <label>
          Quantity (Shares / Lots) *
          <input
            type="number"
            step="any"
            min="0.0001"
            required
            value={f.position_size}
            onChange={set('position_size')}
            placeholder="Required (e.g. 300)"
          />
        </label>
        <label>
          Invested Amount ({c})
          <input
            type="number"
            step="any"
            value={f.invested_amount}
            onChange={set('invested_amount')}
            placeholder={derived.invested !== null ? `Auto: ${derived.invested}` : 'Auto from Entry × Qty'}
          />
        </label>
        <label>
          Risk Amount ({c})
          <input
            type="number"
            step="any"
            value={f.risk_amount}
            onChange={set('risk_amount')}
            placeholder={derived.risk !== null ? `Auto: ${derived.risk}` : plan ? `Plan: ${plan.risk_per_trade}` : ''}
          />
        </label>
        <label>
          Risk : Reward Ratio
          <input
            value={f.risk_reward_ratio}
            onChange={set('risk_reward_ratio')}
            placeholder={derived.rr || (plan ? `1:${plan.risk_reward_ratio}` : '1:2')}
          />
        </label>
        <label>
          Profit / Loss ({c})
          <input
            type="number"
            step="any"
            disabled={isOpen}
            value={isOpen ? '' : f.pnl}
            onChange={set('pnl')}
            placeholder={isOpen ? 'Open trade' : derived.estPnl !== null ? `Auto: ${derived.estPnl}` : 'Enter realized P&L'}
          />
        </label>
        <label>Brokerage / Taxes ({c})<input type="number" step="any" value={f.brokerage} onChange={set('brokerage')} placeholder="Optional" /></label>
        <label>
          Balance After Trade ({c})
          <input
            type="number"
            step="any"
            value={f.balance_amount}
            onChange={set('balance_amount')}
            placeholder={
              derived.previewBalance !== null
                ? `Auto: ${formatMoney(derived.previewBalance, c, { signed: false })}`
                : 'Auto-calculated if blank'
            }
          />
        </label>
        <label>Setup<input value={f.setup} onChange={set('setup')} placeholder="Breakout, pullback, VWAP…" /></label>
        <label>How you felt<input value={f.emotions} onChange={set('emotions')} placeholder="Calm, disciplined, FOMO…" /></label>
      </div>

      {plan && (
        <div className="sizing-hint-bar">
          <span>
            Capital Plan: <strong>{formatMoney(plan.capital_per_trade, c, { signed: false })}</strong>/trade · Max Risk{' '}
            <strong className="loss">{formatMoney(plan.risk_per_trade, c, { signed: false })}</strong> ({plan.risk_percent}%) · R:R{' '}
            <strong>1:{plan.risk_reward_ratio}</strong>
            {derived.previewBalance !== null && (
              <>
                {' '}·{' '}
                {isOpen ? (
                  <span>
                    Open balance: <strong>{formatMoney(derived.previewBalance, c, { signed: false })}</strong>
                    {derived.invested ? ` (-${formatMoney(derived.invested, c, { signed: false })} used)` : ''}
                  </span>
                ) : (
                  <span>
                    Closed balance (full): <strong>{formatMoney(derived.previewBalance, c, { signed: false })}</strong>
                  </span>
                )}
              </>
            )}
          </span>
          <button type="button" className="link-sm" onClick={applyPlanSizing}>
            Auto-size Qty from Entry &amp; SL
          </button>
        </div>
      )}

      <label>Why did you take this trade?
        <textarea rows={3} value={f.reason} onChange={set('reason')} placeholder="Leave empty if you want AI to infer from screenshot" />
      </label>
      <label>What made it win or lose?
        <textarea rows={3} value={f.outcome_notes} onChange={set('outcome_notes')} />
      </label>

      <div className="form-checks">
        <label className="check">
          <input type="checkbox" checked={autoFillOnSave} onChange={(e) => setAutoFillOnSave(e.target.checked)} />
          Auto-fill any blank fields from screenshot with AI on save
        </label>
        <label className="check">
          <input type="checkbox" checked={runAi} onChange={(e) => setRunAi(e.target.checked)} />
          Analyze this trade with AI after saving
        </label>
      </div>

      {error && <p className="error">{error}</p>}
      <div className="actions">
        <button type="button" className="btn" onClick={onCancel} disabled={!!busy}>Cancel</button>
        <button className="btn primary" disabled={!!busy}>{busy || 'Save trade'}</button>
      </div>
    </form>
  );
}
