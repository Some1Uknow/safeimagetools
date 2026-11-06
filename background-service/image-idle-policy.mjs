// Model unload is opt-in. Zero retains the existing always-warm behavior.
export function parseImageIdleSleepMs(value) {
  if (value === undefined || value === null || value === "" || value === "0") return 0;
  const ms = Number(value);
  if (!Number.isSafeInteger(ms) || ms < 60_000 || ms > 3_600_000) {
    throw new Error("premium_image_idle_sleep_ms_invalid");
  }
  return ms;
}

export function shouldSleepImageChild({ idleSleepMs, idleSince, now, hasWork }) {
  return idleSleepMs > 0 && idleSince > 0 && Number.isFinite(now)
    && now - idleSince >= idleSleepMs && !hasWork;
}
// The admission flag can remain true while a cold child warms; never dispatch until it signals ready.
export function canDispatchImageWork({ admissionReady, childWarm, connected, hasWork, maintenanceInFlight }) {
  return Boolean(admissionReady && childWarm && connected && !hasWork && !maintenanceInFlight);
}
