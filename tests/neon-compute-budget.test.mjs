import assert from "node:assert/strict";
import test from "node:test";
import { computeBudget } from "../scripts/neon-compute-budget.mjs";
const reading = { used: 82.35, at: "2026-11-15T11:25:00+05:30", resetAt: "2026-12-01T00:00:00Z" };

test("budget shows remaining runway without inventing a historical sample", () => {
  const result = computeBudget(reading);
  assert.ok(Math.abs(result.remaining - 17.65) < 1e-9);
  assert.equal(result.measuredDailyBurn, null);
  assert.equal(result.estimatedExhaustionAt, null);
  assert.ok(result.targetDailyBurn <= 0.9);
});
test("timestamped usage yields a conditional forecast", () => {
  const result = computeBudget({ ...reading, previousUsed: 81.02, previousAt: "2026-11-15T03:25:00+05:30" });
  assert.equal(result.sampleHours, 8);
  assert.ok(Math.abs(result.measuredDailyBurn - 3.99) < 1e-9);
  assert.equal(result.lastsUntilResetAtMeasuredRate, false);
  assert.match(result.estimatedExhaustionAt, /^2026-11-19/);
});
test("flat usage has no finite exhaustion forecast; invalid readings fail closed", () => {
  assert.equal(computeBudget({ ...reading, previousUsed: reading.used, previousAt: "2026-11-15T03:25:00+05:30" }).estimatedExhaustionAt, null);
  for (const changes of [{ used: -1 }, { resetAt: reading.at }, { previousUsed: 90, previousAt: "2026-11-14T00:00:00Z" }, { previousUsed: 80 }, { limit: 0 }]) assert.throws(() => computeBudget({ ...reading, ...changes }));
});
