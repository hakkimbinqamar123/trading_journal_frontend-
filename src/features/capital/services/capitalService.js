import { httpClient } from '../../../shared';

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export function computePlanPreview(plan = {}) {
  const initial = Math.max(0, Number(plan.initial_capital) || 0);
  const riskPct = Math.max(0, Number(plan.risk_percent) || 0);
  const rr = Math.max(0, Number(plan.risk_reward_ratio) || 0);
  const maxTrades = Math.max(1, Math.round(Number(plan.max_trades) || 1));

  const riskPerTrade = round2(initial * (riskPct / 100));
  const rewardPerTrade = round2(riskPerTrade * rr);
  const capitalPerTrade = round2(initial / maxTrades);
  const totalRiskExposure = round2(riskPerTrade * maxTrades);
  const totalRiskPercent = round2(riskPct * maxTrades);
  const breakevenWinRate = rr > 0 ? Math.round((1 / (1 + rr)) * 1000) / 10 : null;

  return {
    initial_capital: initial,
    risk_percent: riskPct,
    risk_reward_ratio: rr,
    max_trades: maxTrades,
    risk_per_trade: riskPerTrade,
    reward_per_trade: rewardPerTrade,
    capital_per_trade: capitalPerTrade,
    total_risk_exposure: totalRiskExposure,
    total_risk_percent: totalRiskPercent,
    breakeven_win_rate: breakevenWinRate,
  };
}

export function computePositionSize({
  entryPrice,
  stopLoss,
  riskPerTrade,
  maxCapitalPerTrade,
  rrRatio = 2,
  direction = 'long',
}) {
  const entry = Number(entryPrice);
  const sl = Number(stopLoss);
  if (!Number.isFinite(entry) || entry <= 0 || !Number.isFinite(sl) || sl <= 0 || entry === sl) {
    return null;
  }

  const riskPerShare = Math.abs(entry - sl);
  const qtyByRisk = Math.floor(Number(riskPerTrade || 0) / riskPerShare);
  const qtyByCap = maxCapitalPerTrade > 0 ? Math.floor(Number(maxCapitalPerTrade) / entry) : qtyByRisk;
  const qty = Math.max(0, Math.min(qtyByRisk, qtyByCap));
  const invested = round2(qty * entry);
  const actualRisk = round2(qty * riskPerShare);
  const targetPrice =
    direction === 'short'
      ? round2(entry - riskPerShare * rrRatio)
      : round2(entry + riskPerShare * rrRatio);
  const potentialReward = round2(actualRisk * rrRatio);
  const cappedBy = qtyByCap < qtyByRisk ? 'capital' : 'risk';

  return {
    riskPerShare: round2(riskPerShare),
    qtyByRisk,
    qtyByCap,
    qty,
    invested,
    actualRisk,
    targetPrice,
    potentialReward,
    cappedBy,
  };
}

const CAPITAL_CACHE_TTL_MS = 30_000;
let cachedOverview = null;
let cachedAt = 0;
let inflightOverview = null;

export function invalidateCapitalCache() {
  cachedOverview = null;
  cachedAt = 0;
  inflightOverview = null;
}

export const capitalService = {
  getCachedOverview: () => {
    if (cachedOverview && Date.now() - cachedAt < CAPITAL_CACHE_TTL_MS) {
      return cachedOverview;
    }
    return null;
  },
  getOverview: async ({ force = false } = {}) => {
    if (!force && cachedOverview && Date.now() - cachedAt < CAPITAL_CACHE_TTL_MS) {
      return cachedOverview;
    }
    if (!force && inflightOverview) {
      return inflightOverview;
    }
    inflightOverview = httpClient
      .get('/api/capital')
      .then((res) => {
        cachedOverview = res;
        cachedAt = Date.now();
        return res;
      })
      .finally(() => {
        inflightOverview = null;
      });
    return inflightOverview;
  },
  savePlan: async (plan) => {
    const res = await httpClient.put('/api/capital/plan', {
      initial_capital: Number(plan.initial_capital),
      risk_percent: Number(plan.risk_percent),
      risk_reward_ratio: Number(plan.risk_reward_ratio),
      max_trades: Number(plan.max_trades),
      currency: plan.currency || '₹',
    });
    cachedOverview = res;
    cachedAt = Date.now();
    return res;
  },
};
