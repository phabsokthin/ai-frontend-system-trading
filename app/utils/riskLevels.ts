export const MIN_SL_RISK = 5.0;
export const MAX_SL_RISK = 10.0;
export const DEFAULT_RISK_REWARD = 1.5;

/**
 * Clamp a raw Stop Loss point distance into [MIN_SL_RISK, MAX_SL_RISK] (5.0 to 10.0).
 */
export function clampSlRiskDistance(rawDistance: number): number {
  const valid = Number.isFinite(rawDistance) && rawDistance > 0 ? rawDistance : MIN_SL_RISK;
  const clamped = Math.min(Math.max(valid, MIN_SL_RISK), MAX_SL_RISK);
  return Math.round(clamped * 1000) / 1000;
}

/**
 * Return the absolute point distance between entry price and Stop Loss.
 */
export function getSlRiskPoints(
  entryPrice?: number | null,
  sl?: number | null
): number | null {
  if (
    entryPrice == null ||
    sl == null ||
    !Number.isFinite(entryPrice) ||
    !Number.isFinite(sl) ||
    entryPrice <= 0 ||
    sl <= 0
  ) {
    return null;
  }
  return Math.round(Math.abs(entryPrice - sl) * 100) / 100;
}

/**
 * Compute Stop Loss (clamped to 5.0-10.0 risk) and Take Profit levels for a BUY/SELL order.
 */
export function computeOrderSlTp(
  side: "BUY" | "SELL",
  entryPrice: number,
  referenceSl?: number | null,
  atr?: number | null,
  riskReward: number = DEFAULT_RISK_REWARD
): { sl: number; tp: number; slDistance: number } {
  const entry = Math.round(entryPrice * 1000) / 1000;
  let rawDistance = (atr != null && Number.isFinite(atr) && atr > 0 ? atr : 5.0) * 1.5;

  if (referenceSl != null && Number.isFinite(referenceSl) && referenceSl > 0) {
    const refDist = side === "BUY" ? entry - referenceSl : referenceSl - entry;
    if (refDist > 0) {
      rawDistance = refDist;
    }
  }

  const slDistance = clampSlRiskDistance(rawDistance);
  const sl =
    side === "BUY"
      ? Math.round((entry - slDistance) * 1000) / 1000
      : Math.round((entry + slDistance) * 1000) / 1000;
  const tp =
    side === "BUY"
      ? Math.round((entry + slDistance * riskReward) * 1000) / 1000
      : Math.round((entry - slDistance * riskReward) * 1000) / 1000;

  return { sl, tp, slDistance };
}

/**
 * Normalize an unexecuted setup preview so its SL stays within 5.0-10.0 risk
 * and TP1/TP2/TP3 stay aligned with that clamped risk.
 */
export function normalizeSetupRisk<
  T extends {
    direction?: string;
    entry_price?: number;
    stop_loss?: number;
    take_profit?: number;
    sl?: number;
    tp?: number;
    tp1?: number | null;
    tp2?: number | null;
    tp3?: number | null;
  }
>(setup: T): T {
  const dir = setup.direction?.toUpperCase();
  const entry = setup.entry_price;
  const rawSl = setup.sl ?? setup.stop_loss;
  if ((dir !== "BUY" && dir !== "SELL") || !entry || !Number.isFinite(entry)) {
    return setup;
  }

  const rawDist = rawSl && Number.isFinite(rawSl) ? Math.abs(entry - rawSl) : MIN_SL_RISK;
  if (rawDist >= MIN_SL_RISK && rawDist <= MAX_SL_RISK) {
    return setup;
  }

  const clamped = clampSlRiskDistance(rawDist);
  const sign = dir === "BUY" ? 1 : -1;
  const sl = Math.round((entry - sign * clamped) * 1000) / 1000;
  const tp1 = Math.round((entry + sign * clamped * 1.0) * 1000) / 1000;
  const tp2 = Math.round((entry + sign * clamped * 1.5) * 1000) / 1000;
  const tp3 = Math.round((entry + sign * clamped * 2.5) * 1000) / 1000;

  return {
    ...setup,
    stop_loss: sl,
    sl,
    take_profit: tp2,
    tp: tp2,
    tp1,
    tp2,
    tp3,
  };
}
