/*
 * PIT STRATEGY · what kind of market is this?
 * Classifies the market based on recent volatility and trend.
 *   • Volatile: 20‑period ATR > 2 % of the latest close AND a 14‑period RSI that is rising and above 60.
 *   • Trending: price has moved up more than 1 % over the look‑back period.
 *   • Ranging: otherwise (price changes are small and no strong volatility signal).
 */
import type { Snapshot } from "./racer.js";

export type Regime = "trending" | "ranging" | "volatile" | "unknown";

/** Helper: simple moving average of an array of numbers */
function sma(values: number[]): number {
  const sum = values.reduce((a, b) => a + b, 0);
  return sum / values.length;
}

/** Helper: compute true range for a candle */
function trueRange(prev: { h: number; l: number }, cur: { h: number; l: number; c: number }): number {
  const tr1 = cur.h - cur.l;
  const tr2 = Math.abs(cur.h - prev.c);
  const tr3 = Math.abs(cur.l - prev.c);
  return Math.max(tr1, tr2, tr3);
}

/** Compute 20‑period ATR (average true range) */
function computeATR(candles: { h: number; l: number; c: number }[]): number {
  if (candles.length < 21) return 0; // need at least 21 candles for 20‑period ATR
  const trs = [] as number[];
  for (let i = 1; i < candles.length; i++) {
    trs.push(trueRange(candles[i - 1], candles[i]));
  }
  const recent = trs.slice(-20);
  return sma(recent);
}

/** Compute RSI (14‑period) and also return whether it is rising */
function computeRSI(candles: { c: number }[]): { rsi: number; rising: boolean } {
  if (candles.length < 15) return { rsi: 0, rising: false };
  const gains: number[] = [];
  const losses: number[] = [];
  for (let i = candles.length - 15; i < candles.length - 1; i++) {
    const diff = candles[i + 1].c - candles[i].c;
    if (diff > 0) gains.push(diff); else losses.push(-diff);
  }
  const avgGain = sma(gains);
  const avgLoss = sma(losses);
  const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
  const rsi = 100 - 100 / (1 + rs);
  // rising if last RSI > previous RSI
  const prevRsi = (() => {
    const prevGains: number[] = [];
    const prevLosses: number[] = [];
    for (let i = candles.length - 16; i < candles.length - 2; i++) {
      const diff = candles[i + 1].c - candles[i].c;
      if (diff > 0) prevGains.push(diff); else prevLosses.push(-diff);
    }
    const pg = sma(prevGains);
    const pl = sma(prevLosses);
    const prs = pl === 0 ? 100 : pg / pl;
    return 100 - 100 / (1 + prs);
  })();
  return { rsi, rising: rsi > prevRsi };
}

export function regimeOf(snap: Snapshot): Regime {
  const candles = snap.candles;
  if (!candles || candles.length === 0) return "unknown";

  const latestClose = candles[candles.length - 1].c;
  const atr = computeATR(candles);
  const { rsi, rising } = computeRSI(candles);

  // Volatile condition per member description
  if (atr > 0.02 * latestClose && rsi > 60 && rising) {
    return "volatile";
  }

  // Simple trending check: price up >1% over the look‑back window
  const firstClose = candles[0].c;
  if ((latestClose - firstClose) / firstClose > 0.01) {
    return "trending";
  }

  // If not volatile and not trending, treat as ranging
  return "ranging";
}
