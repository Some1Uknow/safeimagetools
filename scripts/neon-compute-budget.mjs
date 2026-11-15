import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

// Offline arithmetic only: input comes from recorded Neon control-plane readings.
export function computeBudget({ limit = 100, used, at, resetAt, previousUsed, previousAt }) {
  const timestamp = Date.parse(at), reset = Date.parse(resetAt);
  if (!Number.isFinite(limit) || limit <= 0 || !Number.isFinite(used) || used < 0 || !Number.isFinite(timestamp) || !Number.isFinite(reset) || reset <= timestamp) throw new Error("invalid_budget_reading");
  const remaining = Math.max(0, limit - used), daysToReset = (reset - timestamp) / 86_400_000;
  let measuredDailyBurn = null, sampleHours = null, estimatedExhaustionAt = null;
  if (previousUsed !== undefined || previousAt !== undefined) {
    const previous = Date.parse(previousAt);
    if (!Number.isFinite(previousUsed) || previousUsed < 0 || previousUsed > used || !Number.isFinite(previous) || previous >= timestamp) throw new Error("invalid_previous_reading_or_counter_reset");
    sampleHours = (timestamp - previous) / 3_600_000;
    measuredDailyBurn = (used - previousUsed) / (sampleHours / 24);
    if (measuredDailyBurn > 0) estimatedExhaustionAt = new Date(timestamp + remaining / measuredDailyBurn * 86_400_000).toISOString();
  }
  return {
    remaining, daysToReset, allowedDailyBurn: remaining / daysToReset,
    targetDailyBurn: Math.min(0.9, remaining / daysToReset * 0.8),
    sampleHours, measuredDailyBurn, estimatedExhaustionAt,
    forecastIsConditional: true,
    lastsUntilResetAtMeasuredRate: measuredDailyBurn === null ? null : measuredDailyBurn * daysToReset <= remaining,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv[2]) throw new Error("Usage: node scripts/neon-compute-budget.mjs <recorded-readings.json>");
  console.log(JSON.stringify(computeBudget(JSON.parse(readFileSync(process.argv[2], "utf8"))), null, 2));
}
