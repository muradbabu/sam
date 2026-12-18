/*
 * BRAKES · position size, stop and take‑profit.
 * Size is calculated so that each trade risks the same share of capital.
 * Stop‑loss is 1×ATR (instead of 1.5×ATR) and take‑profit is 1.5×ATR.
 * A daily loss limit of 5 % of equity is respected by returning a flat decision when exceeded.
 */
import type { Snapshot } from "./racer.js";
import type { Signal } from "./signal.js";

/**
 * Calculate the 20‑period ATR from the last 20 candles.
 * The candles are assumed to be sorted oldest → newest.
 */
function atr20(candles: Snapshot["candles"]): number {
  const period = 20;
  if (candles.length < period) return 0;
  const slice = candles.slice(-period);
  const trs = slice.map((c, i) => {
    if (i === 0) return c.h - c.l;
    const prevClose = slice[i - 1].c;
    return Math.max(c.h - c.l, Math.abs(c.h - prevClose), Math.abs(c.l - prevClose));
  });
  const sum = trs.reduce((a, b) => a + b, 0);
  return sum / period;
}

/**
 * Size and stops for a trade.
 * @param snap   market snapshot
 * @param sig    signal with bias and strength
 * @param equity current equity (must be supplied by the caller)
 * @param dailyLoss cumulative loss for the day (must be supplied by the caller)
 * @returns size, stop and take values
 */
export function sizeAndStops(
  snap: Snapshot,
  sig: Signal,
  equity: number,
  dailyLoss: number
): { size: number; stop: number; take: number } {
  const last = snap.candles[snap.candles.length - 1].c;
  const dir = sig.bias === "long" ? 1 : -1;

  // stop‑loss and take‑profit based on ATR (tighter stop for more opportunities)
  const atr = atr20(snap.candles);
  const stop = last * (1 - 0.01 * dir) - dir * atr; // 1×ATR
  const take = last * (1 + 0.01 * dir) + dir * 1.5 * atr; // 1.5×ATR

  // size so that 2 % of equity is risked (distance to stop is used)
  const riskPerTrade = 0.02 * equity;
  const size = riskPerTrade / Math.abs(stop - last);

  // enforce daily loss limit: if exceeded, return flat (size 0)
  if (dailyLoss >= 0.05 * equity) {
    return { size: 0, stop: 0, take: 0 };
  }

  return { size, stop, take };
}
