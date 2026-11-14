// Model unload is opt-in. Zero retains the existing always-warm behavior.
export function parseImageIdleSleepMs(value) {
  if (value === undefined || value === null || value === "" || value === "0") return 0;
  const ms = Number(value);
  if (!Number.isSafeInteger(ms) || ms < 60_000 || ms > 3_600_000) {
    throw new Error("premium_image_idle_sleep_ms_invalid");
  }
  return ms;
}

// The queue poll doubles its delay while the queue stays empty so the database can suspend.
export const IMAGE_POLL_FAST_MS = 1_000;
export const DEFAULT_IDLE_SWEEP_MS = 30 * 60_000;

// The idle sweep is the only fixed-interval database activity. Traffic that already flows
// through this process wakes the same cycle immediately; the sweep only catches work that
// arrived without any HTTP signal. It must stay well above Neon's compute suspend window.
export function parseIdleSweepMs(value) {
  if (value === undefined || value === null || value === "") return DEFAULT_IDLE_SWEEP_MS;
  const ms = Number(value);
  if (!Number.isSafeInteger(ms) || ms < 60_000 || ms > 6 * 60 * 60_000) {
    throw new Error("premium_idle_sweep_ms_invalid");
  }
  return ms;
}

export function nextImagePollDelayMs(currentMs, { foundWork = false, fastMs = IMAGE_POLL_FAST_MS, maxMs = DEFAULT_IDLE_SWEEP_MS } = {}) {
  if (typeof currentMs !== "number" || !Number.isFinite(currentMs) || currentMs < fastMs || foundWork) return fastMs;
  return Math.min(currentMs * 2, maxMs);
}

export function shouldSleepImageChild({ idleSleepMs, idleSince, now, hasWork }) {
  return idleSleepMs > 0 && idleSince > 0 && Number.isFinite(now)
    && now - idleSince >= idleSleepMs && !hasWork;
}
// The admission flag can remain true while a cold child warms; never dispatch until it signals ready.
export function canDispatchImageWork({ admissionReady, childWarm, connected, hasWork, maintenanceInFlight }) {
  return Boolean(admissionReady && childWarm && connected && !hasWork && !maintenanceInFlight);
}
