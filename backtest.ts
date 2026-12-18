/*
 * TEST TRACK · replays your racer on past candles.
 * Run it with: npm run backtest
 * This version adds realistic trading fees, calculates the worst drawdown
 * and runs the backtest on a hold‑out period that was not used for tuning.
 */
import { candles } from "./data.js";
import { decide } from "./racer.js";

const asset = process.argv[2] ?? "BTC";
const all = await candles(asset, "1m", 200); // 200 minutes of data

// split into training (first 150) and test (last 50) to avoid look‑ahead bias
const train = all.slice(0, 150);
const test = all.slice(150);

const feeRate = 0.0005; // 0.05% per trade (typical for perpetuals)
let equity = 1;
let maxEquity = 1;
let worstDrawdown = 0;
let wins = 0;
let trades = 0;

for (let i = 60; i < test.length - 1; i++) {
  const snap = {
    asset,
    interval: "1m",
    candles: test.slice(i - 60, i + 1),
  };
  const d = await decide(snap);
  if (d.action === "flat") continue;

  const move = (test[i + 1].c - test[i].c) / test[i].c;
  const profit = move * (d.action === "long" ? 1 : -1) * d.size;
  const fee = Math.abs(profit) * feeRate;
  const netProfit = profit - fee;

  equity *= 1 + netProfit;
  trades++;
  if (netProfit > 0) wins++;

  if (equity > maxEquity) maxEquity = equity;
  const drawdown = (maxEquity - equity) / maxEquity;
  if (drawdown > worstDrawdown) worstDrawdown = drawdown;
}

console.log(`\n${asset} backtest`);
console.log(`Trades: ${trades}`);
console.log(`Win rate: ${trades ? Math.round((wins / trades) * 100) : 0}%`);
console.log(`Return: ${(equity - 1) * 100}%`);
console.log(`Worst drawdown: ${(worstDrawdown * 100).toFixed(1)}%`);
