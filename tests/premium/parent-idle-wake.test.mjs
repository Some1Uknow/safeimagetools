import assert from "node:assert/strict";
import test from "node:test";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

// The parent must keep serving /health from process memory alone. A health endpoint that
// queries PostgreSQL would itself keep Neon compute permanently awake, and the parent must
// survive a temporarily unreachable database (it retries via wake cycles, not by crashing).
test("parent health endpoint stays database-free and the parent survives a dead database", async () => {
  const port = 4600 + Math.floor(Math.random() * 400);
  const child = spawn(process.execPath, ["--experimental-strip-types", fileURLToPath(new URL("../../background-service/index.mjs", import.meta.url))], {
    cwd: fileURLToPath(new URL("../../", import.meta.url)),
    env: {
      ...process.env,
      NODE_ENV: "test",
      PORT: String(port),
      // Port 1 on loopback refuses connections immediately; no local database is required.
      DATABASE_UNPOOLED_URL: `postgresql://postgres:postgres@127.0.0.1:1/safeimagetools_test?application_name=premium-test`,
      PREMIUM_WORKER_HEALTH_PORT: String(port),
      SPONSOR_RUNTIME_ENABLED: "",
      PREMIUM_IMAGE_IDLE_SLEEP_MS: "",
      PREMIUM_IDLE_SWEEP_MS: "",
      RAILWAY_API_ENABLED: "1",
      API_PROXY_SECRET: "test-parent-proxy-secret-0000000000000000000",
      BETTER_AUTH_URL: `http://127.0.0.1:${port}`,
      BETTER_AUTH_SECRET: "test-parent-auth-secret-000000000000000000000",
      TEST_DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:1/safeimagetools_test?application_name=premium-test",
      GOOGLE_CLIENT_ID: "test-client",
      GOOGLE_CLIENT_SECRET: "test-secret",
      PREMIUM_RESOURCE_METRICS: "",
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (chunk) => { output += chunk; });
  child.stderr.on("data", (chunk) => { output += chunk; });
  const unexpectedExit = new Promise((_, reject) => {
    child.once("exit", (code, signal) => reject(new Error(`parent exited early (code=${code} signal=${signal}): ${output.slice(-800)}`)));
  });
  unexpectedExit.catch(() => undefined);
  try {
    const deadline = Date.now() + 30_000;
    while (!output.includes("Premium parent health endpoint listening")) {
      if (Date.now() > deadline) throw new Error(`parent never announced its health endpoint: ${output.slice(-800)}`);
      await Promise.race([new Promise((resolve) => setTimeout(resolve, 250)), unexpectedExit]);
    }
    // Give the startup heartbeat and first poll a moment to fail against the dead database.
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    const response = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(5_000) });
    assert.equal(response.status, 200, "health must not depend on the database");
    const body = await response.json();
    assert.equal(body.ok, true);
    assert.equal(body.parent, "ready");
    assert.equal(typeof body.release, "object");
    assert.equal(body.imageReady, false);
    assert.equal(typeof body.imageCircuitOpen, "boolean");
    assert.equal(body.lastDbOkAgoMs, null, "no successful database round trip happened");
    assert.equal(body.database.lastObservedState, "error");
    assert.equal(typeof body.database.lastFailureCode, "string");
    assert.equal(body.idleSweepMs, null, "empty periodic sweeps are disabled");
    const other = await fetch(`http://127.0.0.1:${port}/nope`, { signal: AbortSignal.timeout(5_000) });
    assert.equal(other.status, 404);
    const plans = await fetch(`http://127.0.0.1:${port}/api/billing/plans`, {
      headers: { "x-sit-proxy-secret": "test-parent-proxy-secret-0000000000000000000" },
      signal: AbortSignal.timeout(5_000),
    });
    assert.equal(plans.status, 200, "anonymous pricing remains available with the database offline");
    const prices = (await plans.json()).data;
    assert.equal(prices.plans.monthly.amountCents, 199);
    assert.equal(prices.creditPacks.max.credits, 75);
    assert.equal(prices.checkoutEnabled, false);
  } finally {
    child.kill("SIGTERM");
    await new Promise((resolve) => child.once("exit", resolve));
  }
}, 60_000);

// Run the real parent loop with a virtual clock and boundary fakes. This exercises
// request/timer ordering without models, provider calls, or ten-minute sleeps.
async function parentHarness({ idleSleepMs = "", pendingRetryMs = null, queued = 0 } = {}) {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const { EventEmitter } = await import("node:events");
  const wakePolicy = await import("../../background-service/api-wake-policy.mjs");
  const { nextMaintenanceDelay } = await import("../../background-service/maintenance-deadlines.mjs");
  const policy = await import("../../background-service/image-idle-policy.mjs");
  let now = 1_000_000, heartbeatAt = 0, handler, claims = 0, retryAt = null, processed = 0, queries = 0;
  if (pendingRetryMs !== null) retryAt = now + pendingRetryMs;
  let kills = 0, heldClaim, offline = false;
  const databaseFailure = () => Object.assign(new Error("test database unavailable"), { code: "ECONNREFUSED" });
  const logs = [];
  const timers = new Map(); let timerId = 0;
  const timer = (fn, delay, interval = false) => { const id = ++timerId; timers.set(id, { fn, at: now + delay, delay, interval }); return id; };
  const flush = async () => { for (let i = 0; i < 40; i++) await Promise.resolve(); };
  const pool = {
    on() {}, async end() {},
    async query(sql) {
      queries++;
      if (offline) throw databaseFailure();
      if (sql.includes("INSERT INTO service_health")) heartbeatAt = now;
      if (sql.includes("next_delay_ms")) return { rows: [{ next_delay_ms: retryAt === null ? null : Math.max(0, retryAt - now) }] };
      return { rows: [{ image_circuit_open: false, cost_breach: false }], rowCount: 0 };
    },
  };
  class ClockDate extends Date { constructor(...args) { super(...(args.length ? args : [now])); } static now() { return now; } }
  const dependencies = {
    ...policy, ...wakePolicy, nextMaintenanceDelay, Date: ClockDate, URL, console: { log: value => logs.push(JSON.parse(value)) },
    process: { env: { DATABASE_URL: "postgresql://test@127.0.0.1/test", NODE_ENV: "test", PREMIUM_IMAGE_IDLE_SLEEP_MS: idleSleepMs }, stdout: { write() {} }, once() {}, uptime: () => 1 },
    setTimeout: (fn, ms) => timer(fn, ms), clearTimeout: id => timers.delete(id),
    setInterval: (fn, ms) => timer(fn, ms, true), clearInterval: id => timers.delete(id),
    pg: { Pool: function () { return pool; } }, databasePoolOptions: () => ({}),
    readFile: async () => { throw Error("no manifest in harness"); }, fileURLToPath: url => url.pathname,
    fork: () => {
      const child = new EventEmitter(); child.connected = true;
      child.kill = () => { kills++; child.connected = false; child.emit("exit", 0, null); };
      child.send = work => timer(() => child.emit("message", { ...work, type: "work_finished" }), 100);
      queueMicrotask(() => child.emit("message", { type: "ready" })); return child;
    },
    createImageStorage: () => ({}), createDodoClient: () => ({}), getPremiumBillingConfig: () => ({}),
    createApiGateway: (_env, hooks = {}) => async (request, response) => {
      const meta = { path: request.url, method: request.method };
      await hooks.beforeHandle?.(meta);
      response.statusCode = !request.url.startsWith("/api/images/") || now - heartbeatAt <= 90_000 ? 200 : 503;
      await hooks.afterHandle?.({ ...meta, status: response.statusCode });
    },
    createServer: callback => { handler = callback; return { once() {}, off() {}, listen(_port, _host, done) { done(); } }; },
    startResourceMetrics: () => () => {},
    claimNextImageWork: async () => {
      claims++;
      if (offline) throw databaseFailure();
      const work = queued-- > 0 ? { kind: "job", id: "test", leaseToken: "test-lease" } : null;
      const gate = heldClaim; heldClaim = undefined;
      if (gate) await gate.promise;
      return work;
    },
    expireStaleImageLeases: async () => {}, failImageLease: async () => {},
    reconcileStaleSubscriptions: async () => {}, pruneBillingRows: async () => {}, runImageMaintenance: async () => {},
    processBillingInbox: async () => { if (offline) throw databaseFailure(); if (retryAt !== null && now >= retryAt) { processed++; retryAt = null; } return {}; },
  };
  let source = await readFile(new URL("../../background-service/index.mjs", import.meta.url), "utf8");
  source = source.replace(/^import .*;\n/gm, "").replaceAll("import.meta.url", JSON.stringify(new URL("../../background-service/index.mjs", import.meta.url).href));
  await runInNewContext(`(async () => { ${source} })()`, dependencies);
  await flush();
  return {
    get logs() { return logs; },
    enqueue() { queued = 1; },
    setOffline(value) { offline = value; },
    pauseNextClaim() { let release; const promise = new Promise(resolve => { release = resolve; }); heldClaim = { promise }; return release; },
    async health() { let value; await handler({ url: "/health", method: "GET" }, { writeHead() { return { end(body) { value = JSON.parse(body); } }; } }); return value; },
    get queries() { return queries; }, get kills() { return kills; },
    get claims() { return claims; }, get processed() { return processed; },
    setRetry(ms) { retryAt = now + ms; },
    async request(path = "/api/images/submit", method = "POST") { const response = {}; await handler({ url: path, method }, response); await flush(); return response.statusCode; },
    async advance(ms) {
      const target = now + ms;
      while (true) {
        const next = [...timers].filter(([, value]) => value.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
        if (!next) break;
        const [id, value] = next; now = value.at; timers.delete(id);
        if (value.interval) timers.set(id, { ...value, at: now + value.delay });
        value.fn(); await flush();
      }
      now = target; await flush();
    },
  };
}

test("first image admission after idle sees a refreshed heartbeat", async () => {
  const parent = await parentHarness();
  await parent.advance(120_000);
  assert.equal(await parent.request(), 200, "the first request must not be rejected before wake refreshes the stale heartbeat");
});

test("continuous API traffic cannot postpone queue polling indefinitely", async () => {
  const parent = await parentHarness();
  const before = parent.claims;
  for (let i = 0; i < 10; i++) { await parent.request(); await parent.advance(500); }
  assert.ok(parent.claims > before, "requests faster than the poll timer must not keep resetting its deadline");
});

test("pending billing retry runs without another request or the idle sweep", async () => {
  const parent = await parentHarness();
  parent.setRetry(15_000);
  await parent.advance(5_000); await parent.request();
  await parent.advance(16_000);
  assert.equal(parent.processed, 1, "a durable 15-second billing retry must not wait for the 30-minute sweep");
});


test("empty queues remain silent beyond the former sweep interval", async () => {
  const parent = await parentHarness();
  await parent.advance(30 * 60_000 + 10_000);
  const afterSweep = parent.queries;
  await parent.advance(10 * 60_000);
  assert.equal(parent.queries, afterSweep, "the former sweep interval must not restart database polling");
});

test("an empty parent stays parked for twenty-four hours", async () => {
  const parent = await parentHarness();
  await parent.advance(10_000);
  const queries = parent.queries;
  await parent.advance(24 * 60 * 60_000);
  assert.equal(parent.queries, queries, "neither an empty poll nor a fixed sweep may wake PostgreSQL");
});


test("startup recovers an outstanding retry without any traffic", async () => {
  const parent = await parentHarness({ pendingRetryMs: 15_000 });
  await parent.advance(16_000);
  assert.equal(parent.processed, 1);
});

test("native idle unload uses memory only and leaves the queue parked", async () => {
  const parent = await parentHarness({ idleSleepMs: "60000" });
  await parent.advance(10_000);
  const queries = parent.queries;
  await parent.advance(120_000);
  assert.equal(parent.kills, 1);
  assert.equal(parent.queries, queries);
});

test("startup drains queued work then parks", async () => {
  const parent = await parentHarness({ queued: 1 });
  await parent.advance(10_000);
  assert.ok(parent.claims >= 2, "claim the recovered job and confirm the queue drained");
  const queries = parent.queries;
  await parent.advance(24 * 60 * 60_000);
  assert.equal(parent.queries, queries);
});


test("read-only and unknown requests leave an empty parent parked", async () => {
  const parent = await parentHarness(); await parent.advance(120_000);
  const queries = parent.queries, claims = parent.claims;
  for (const path of ["/api/billing/plans", "/api/auth/get-session", "/api/not-a-route"]) {
    assert.equal(await parent.request(path, "GET"), 200);
  }
  await parent.advance(60_000);
  assert.equal(parent.queries, queries);
  assert.equal(parent.claims, claims);
});


test("health reports parked state from memory and wake logs contain no request data", async () => {
  const parent = await parentHarness(); await parent.advance(10_000);
  const queries = parent.queries;
  const health = await parent.health();
  assert.equal(health.processAlive, true);
  assert.equal(health.imageQueueParked, true);
  assert.equal(health.nextMaintenanceAt, null);
  assert.equal(health.database.lastObservedState, "ok");
  assert.equal(parent.queries, queries);
  assert.ok(parent.logs.some(log => log.reason === "startup"));
  assert.ok(parent.logs.every(log => !JSON.stringify(log).match(/leaseToken|cookie|password|guest:test/)));
});

test("a submission during an in-flight empty claim cannot be stranded", async () => {
  const parent = await parentHarness(); await parent.advance(10_000);
  const claims = parent.claims, release = parent.pauseNextClaim();
  await parent.request(); await parent.advance(2_500);
  parent.enqueue(); await parent.request(); await parent.advance(2_000);
  release(); await parent.advance(10_000);
  assert.ok(parent.claims >= claims + 3, "finish the stale empty claim, process the new work, then confirm drain");
});


test("database failure backs off and recovers without new traffic", async () => {
  const parent = await parentHarness({ pendingRetryMs: 15_000 });
  await parent.advance(10_000); parent.setOffline(true);
  const before = parent.queries;
  await parent.advance(25_000);
  assert.equal((await parent.health()).database.lastObservedState, "error");
  assert.ok(parent.queries - before < 10, "failure recovery must not spin on an overdue row");
  parent.setOffline(false); await parent.advance(60_000);
  assert.equal(parent.processed, 1);
  assert.equal((await parent.health()).database.lastObservedState, "ok");
});
