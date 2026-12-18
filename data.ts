/*
 * AERODYNAMICS · market data for practice and backtests.
 * Candles come from Hyperliquid's public API (no key needed).
 * Added funding and open interest retrieval from Hyperliquid's metaAndAssetCtxs endpoint.
 */
import type { Candle, Snapshot } from "./racer.js";

/** Fetch 1‑minute candles (or other interval) for an asset. */
export async function candles(asset: string, interval = "4h", days = 120): Promise<Candle[]> {
  const endTime = Date.now();
  const startTime = endTime - days * 864e5;
  const r = await fetch("https://api.hyperliquid.xyz/info", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "candleSnapshot",
      req: { coin: asset, interval, startTime, endTime },
    }),
  });
  if (!r.ok) throw new Error(`market data answered ${r.status}`);
  const rows = (await r.json()) as { t: number; o: string; h: string; l: string; c: string; v: string }[];
  return rows.map(x => ({ t: x.t, o: +x.o, h: +x.h, l: +x.l, c: +x.c, v: +x.v }));
}

/** Fetch funding rate and open interest for a given asset from Hyperliquid. */
async function fetchFundingAndOi(asset: string): Promise<{ funding?: number; openInterest?: number }> {
  const r = await fetch("https://api.hyperliquid.xyz/info", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ type: "metaAndAssetCtxs" }),
  });
  if (!r.ok) throw new Error(`meta data answered ${r.status}`);
  const [universe, contexts] = (await r.json()) as [
    { name: string }[],
    {
      funding?: number;
      openInterest?: number;
      markPx?: number;
      oraclePx?: number;
      premium?: number;
      dayNtlVlm?: number;
      prevDayPx?: number;
    }[]
  ];
  const idx = universe.findIndex(u => u.name === asset);
  if (idx === -1) return {};
  const ctx = contexts[idx];
  return { funding: ctx.funding, openInterest: ctx.openInterest };
}

/** Build a snapshot that includes candles, funding and open interest. */
export async function snapshot(asset: string, interval = "4h"): Promise<Snapshot> {
  const candlesData = await candles(asset, interval, 20);
  const { funding, openInterest } = await fetchFundingAndOi(asset);
  return {
    asset,
    interval,
    candles: candlesData.slice(-60),
    funding,
    openInterest,
  };
}
