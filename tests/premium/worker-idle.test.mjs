import assert from "node:assert/strict";
import test from "node:test";
import { parseImageIdleSleepMs, shouldSleepImageChild, canDispatchImageWork, parseIdleSweepMs, nextImagePollDelayMs, IMAGE_POLL_FAST_MS } from "../../background-service/image-idle-policy.mjs";

test("idle unload is disabled unless explicitly enabled", () => {
  for (const value of [undefined, null, "", "0"]) assert.equal(parseImageIdleSleepMs(value), 0);
  assert.equal(parseImageIdleSleepMs("120000"), 120_000);
  for (const value of ["600", "not-a-number", "-1", "3600001", "120000.5"]) {
    assert.throws(() => parseImageIdleSleepMs(value), /premium_image_idle_sleep_ms_invalid/);
  }
});

test("idle child sleep requires a warm idle window with no active work", () => {
  const idleSince = 1_000;
  assert.equal(shouldSleepImageChild({ idleSleepMs: 0, idleSince, now: 500_000, hasWork: false }), false);
  assert.equal(shouldSleepImageChild({ idleSleepMs: 120_000, idleSince, now: 120_999, hasWork: false }), false);
  assert.equal(shouldSleepImageChild({ idleSleepMs: 120_000, idleSince, now: 121_000, hasWork: true }), false);
  assert.equal(shouldSleepImageChild({ idleSleepMs: 120_000, idleSince, now: 121_000, hasWork: false }), true);
  assert.equal(shouldSleepImageChild({ idleSleepMs: 120_000, idleSince: 0, now: 121_000, hasWork: false }), false);
});

test("admission remains safe while the native child is cold or still starting", () => {
  const base = { admissionReady: true, childWarm: true, connected: true, hasWork: false, maintenanceInFlight: false };
  assert.equal(canDispatchImageWork(base), true);
  assert.equal(canDispatchImageWork({ ...base, childWarm: false }), false);
  assert.equal(canDispatchImageWork({ ...base, connected: false }), false);
  assert.equal(canDispatchImageWork({ ...base, hasWork: true }), false);
  assert.equal(canDispatchImageWork({ ...base, admissionReady: false }), false);
  assert.equal(canDispatchImageWork({ ...base, maintenanceInFlight: true }), false);
});

test("idle sweep interval defaults to thirty minutes and rejects unsafe values", () => {
  for (const value of [undefined, null, ""]) assert.equal(parseIdleSweepMs(value), 30 * 60_000);
  assert.equal(parseIdleSweepMs("600000"), 600_000);
  assert.equal(parseIdleSweepMs(String(6 * 60 * 60_000)), 6 * 60 * 60_000);
  // A sweep below one minute is never useful; the default stays far above Neon's suspend window.
  for (const value of ["59999", "not-a-number", "-1", String(6 * 60 * 60_000 + 1), "1.5"]) {
    assert.throws(() => parseIdleSweepMs(value), /premium_idle_sweep_ms_invalid/);
  }
});

test("queue poll delay doubles while idle, caps at the sweep, and resets on work", () => {
  const maxMs = 30 * 60_000;
  const delays = [];
  let delay = nextImagePollDelayMs(0, { maxMs });
  for (let index = 0; index < 24; index += 1) {
    delay = nextImagePollDelayMs(delay, { maxMs });
    delays.push(delay);
  }
  assert.deepEqual(delays.slice(0, 5), [2_000, 4_000, 8_000, 16_000, 32_000]);
  const firstCap = delays.findIndex((value) => value === maxMs);
  assert.ok(firstCap > 5, "the backoff should reach the cap by doubling, not sooner");
  assert.ok(delays.slice(firstCap).every((value) => value === maxMs), "the delay pins at the cap afterwards");
  // Within ten empty polls a single gap must exceed Neon's ~5 minute suspend window.
  assert.ok(delays.slice(0, 10).some((value) => value > 300_000));
  assert.equal(nextImagePollDelayMs(maxMs, { maxMs }), maxMs);
  assert.equal(nextImagePollDelayMs(maxMs, { foundWork: true, maxMs }), IMAGE_POLL_FAST_MS);
  assert.equal(nextImagePollDelayMs(-5, { maxMs }), IMAGE_POLL_FAST_MS);
  assert.equal(nextImagePollDelayMs(Number.NaN, { maxMs }), IMAGE_POLL_FAST_MS);
});
