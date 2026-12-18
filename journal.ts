/*
 * TELEMETRY · every decision with its inputs, and its outcome when the next round arrives.
 * The file stores a JSON line for each decision. When a new snapshot arrives we try to
 * update the previous entry for the same asset with the profit/loss that resulted from
 * the trade. The outcome is calculated as (close‑price – entry‑price) * size, taking the
 * sign of the action (long = +, short = –). If no previous entry exists we simply record
 * the new decision.
 */
import { appendFile, readFile } from "node:fs/promises";
import type { Decision, Snapshot } from "./racer.js";

/**
 * Record a decision and, if possible, the result of the previous trade for the same asset.
 * @param snap  The market snapshot that triggered the decision.
 * @param d     The decision produced by the racer.
 */
export async function record(snap: Snapshot, d: Decision) {
  const now = new Date().toISOString();
  const price = snap.candles[snap.candles.length - 1]?.c ?? null;

  // Try to read the existing journal to find the last entry for this asset.
  let previous: any = null;
  try {
    const data = await readFile("journal.jsonl", "utf8");
    const lines = data.trim().split(/\n/).filter(Boolean);
    for (let i = lines.length - 1; i >= 0; i--) {
      const entry = JSON.parse(lines[i]);
      if (entry.asset === snap.asset && entry.outcome === undefined) {
        previous = entry;
        break;
      }
    }
  } catch (_) {
    // If the file does not exist yet we simply ignore the error.
  }

  // If we have a previous entry without an outcome, compute it now.
  if (previous && previous.price != null && price != null) {
    const direction = previous.action === "long" ? 1 : previous.action === "short" ? -1 : 0;
    const pnl = direction * (price - previous.price) * previous.size;
    // Append an updated line that includes the outcome.
    await appendFile(
      "journal.jsonl",
      JSON.stringify({ ...previous, outcome: pnl, atClose: now }) + "\n"
    );
  }

  // Record the new decision (outcome will be filled on the next call).
  const entry = { at: now, asset: snap.asset, price, ...d };
  await appendFile("journal.jsonl", JSON.stringify(entry) + "\n");
}
