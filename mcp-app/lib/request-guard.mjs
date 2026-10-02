function positiveInteger(value, fallback) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}

function clientKey(request) {
  const forwarded = request.headers["x-forwarded-for"];
  const firstForwarded = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  return firstForwarded?.split(",", 1)[0]?.trim()
    || request.socket.remoteAddress
    || "unknown";
}

export function createRequestGuard({
  maxConcurrent = positiveInteger(process.env.MAX_CONCURRENT_JOBS, 2),
  maxRequests = positiveInteger(process.env.RATE_LIMIT_MAX_REQUESTS, 120),
  windowMs = positiveInteger(process.env.RATE_LIMIT_WINDOW_MS, 60_000),
  now = () => Date.now(),
} = {}) {
  let active = 0;
  const buckets = new Map();

  function cleanup(timestamp) {
    for (const [key, bucket] of buckets) {
      if (timestamp - bucket.startedAt >= windowMs) buckets.delete(key);
    }
  }

  function acquire(request) {
    const timestamp = now();
    cleanup(timestamp);

    if (active >= maxConcurrent) {
      return { ok: false, reason: "concurrency", retryAfterSeconds: 2 };
    }

    const key = clientKey(request);
    const existing = buckets.get(key);
    const bucket = existing && timestamp - existing.startedAt < windowMs
      ? existing
      : { startedAt: timestamp, count: 0 };

    if (bucket.count >= maxRequests) {
      const retryAfterSeconds = Math.max(1, Math.ceil((windowMs - (timestamp - bucket.startedAt)) / 1000));
      buckets.set(key, bucket);
      return { ok: false, reason: "rate", retryAfterSeconds };
    }

    bucket.count += 1;
    buckets.set(key, bucket);
    active += 1;
    let released = false;

    return {
      ok: true,
      release() {
        if (released) return;
        released = true;
        active = Math.max(0, active - 1);
      },
    };
  }

  return Object.freeze({
    acquire,
    get active() { return active; },
    maxConcurrent,
    maxRequests,
    windowMs,
  });
}
