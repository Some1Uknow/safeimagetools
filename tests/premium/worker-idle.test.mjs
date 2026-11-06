import assert from "node:assert/strict";
import test from "node:test";
import { parseImageIdleSleepMs, shouldSleepImageChild, canDispatchImageWork } from "../../background-service/image-idle-policy.mjs";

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
