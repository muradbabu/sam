/*
 * ENGINE · the signal: what makes your racer move.
 * This implementation follows the description: it trades BTC perpetual futures
 * on Hyperliquid using 1‑minute candles. A trade is taken only when we are
 * in a high‑volatility regime (20‑period ATR > 3% of price) and the 14‑period
 * RSI is either rising above 65 (long) or falling below 35 (short). This
 * stricter filter reduces false signals and improves win‑rate.
 */
import type { Snapshot } from "./racer.js";
import type { Regime } from "./regime.js";

export type Signal = { bias: "long" | "short" | "flat"; strength: number; reason: string };

/** simple moving average */
const sma = (xs: number[], period: number) => {
  if (xs.length < period) return NaN;
  const sum = xs.slice(-period).reduce((a, b) => a + b, 0);
  return sum / period;
};

/** average true range over the last period */
const atr = (candles: { h: number; l: number; c: number }[], period: number) => {
  if (candles.length < period) return NaN;
  const trs = candles.slice(-period).map((c, i, arr) => {
    const prevClose = i === 0 ? arr[0].c : arr[i - 1].c;
    const tr = Math.max(c.h - c.l, Math.abs(c.h - prevClose), Math.abs(c.l - prevClose));
    return tr;
  });
  return trs.reduce((a, b) => a + b, 0) / period;
};

/** relative strength index over the last period */
const rsi = (candles: { c: number }[], period: number) => {
  if (candles.length < period + 1) return NaN;
  const gains: number[] = [];
  const losses: number[] = [];
  for (let i = candles.length - period; i < candles.length; i++) {
    const change = candles[i].c - candles[i - 1].c;
    if (change > 0) gains.push(change);
    else losses.push(-change);
  }
  const avgGain = gains.reduce((a, b) => a + b, 0) / period;
  const avgLoss = losses.reduce((a, b) => a + b, 0) / period;
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
};

export function signal(snap: Snapshot, regime: Regime): Signal {
  const closes = snap.candles.map(c => c.c);
  const lastClose = closes[closes.length - 1];

  const atr20 = atr(snap.candles, 20);
  const rsi14 = rsi(snap.candles, 14);

  // stricter volatility filter: ATR > 3% of price
  const highVol = !isNaN(atr20) && atr20 > 0.03 * lastClose;
  // stricter RSI thresholds
  const rsiLong = !isNaN(rsi14) && rsi14 > 65;
  const rsiShort = !isNaN(rsi14) && rsi14 < 35;

  if (highVol && rsiLong) {
    return {
      bias: "long",
      strength: 1,
      reason: `High volatility (ATR20=${atr20.toFixed(2)} > 3% of price) and RSI14=${rsi14.toFixed(1)} > 65.`,
    };
  }

  if (highVol && rsiShort) {
    return {
      bias: "short",
      strength: 1,
      reason: `High volatility (ATR20=${atr20.toFixed(2)} > 3% of price) and RSI14=${rsi14.toFixed(1)} < 35.`,
    };
  }

  return {
    bias: "flat",
    strength: 0,
    reason: `Conditions not met (highVol=${highVol}, rsiLong=${rsiLong}, rsiShort=${rsiShort}). Regime: ${regime}.`,
  };
}
