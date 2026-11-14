import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fork } from "node:child_process";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { databasePoolOptions } from "../api/_lib/db.ts";
import { createDodoClient } from "../api/_lib/dodo-client.ts";
import { getPremiumBillingConfig } from "../api/_lib/billing.ts";
import { claimNextImageWork, expireStaleImageLeases, failImageLease } from "../api/_lib/image-jobs.ts";
import { createImageStorage } from "../api/_lib/image-storage.ts";
import { processBillingInbox, pruneBillingRows, reconcileStaleSubscriptions } from "./maintenance.mjs";
import { runImageMaintenance } from "./image-maintenance.mjs";
import { createApiGateway } from "./api-gateway.mjs";
import { startResourceMetrics } from "./resource-metrics.mjs";
import { parseImageIdleSleepMs, shouldSleepImageChild, canDispatchImageWork, parseIdleSweepMs, nextImagePollDelayMs, IMAGE_POLL_FAST_MS } from "./image-idle-policy.mjs";

const databaseUrl = process.env.DATABASE_UNPOOLED_URL ?? process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("Set DATABASE_UNPOOLED_URL or DATABASE_URL before starting the Premium parent service.");
const parsedDatabaseUrl = new URL(databaseUrl);
if (parsedDatabaseUrl.protocol !== "postgres:" && parsedDatabaseUrl.protocol !== "postgresql:") {
  throw new Error("The Premium parent service requires PostgreSQL.");
}

const { Pool } = pg;
const pool = new Pool(databasePoolOptions(databaseUrl, 2, process.env, {
  // Neon compute can need a few seconds to wake from suspension; this long-lived worker can wait.
  connectionTimeoutMillis: 10_000,
}));
pool.on("error", () => undefined);
const imageStorage = createImageStorage();

let billingConfig;
let provider;
try {
  billingConfig = getPremiumBillingConfig(process.env);
  provider = createDodoClient(process.env);
} catch {
  // The parent remains available to report health while billing credentials are not installed.
}

const safeVersion = (process.env.PREMIUM_BUILD_VERSION ?? "local").replace(/[^A-Za-z0-9._-]/g, "").slice(0, 80) || "local";
let releaseProvenance = { sourceCommit: null, releaseId: null, sourceTreeSha256: null };
try {
  const manifest = JSON.parse(await readFile(new URL("../release-provenance.json", import.meta.url), "utf8"));
  releaseProvenance = {
    sourceCommit: typeof manifest.sourceCommit === "string" ? manifest.sourceCommit : null,
    releaseId: typeof manifest.releaseId === "string" ? manifest.releaseId : null,
    sourceTreeSha256: typeof manifest.sourceTreeSha256 === "string" ? manifest.sourceTreeSha256 : null,
  };
} catch { /* Local development and older releases have no bundle manifest. */ }
const healthPort = Number(process.env.PORT ?? process.env.PREMIUM_WORKER_HEALTH_PORT ?? 4346);
const healthHost = process.env.PREMIUM_WORKER_HEALTH_HOST?.trim() || (process.env.NODE_ENV === "test" ? "127.0.0.1" : "0.0.0.0");
if (!new Set(["127.0.0.1", "::1", "0.0.0.0"]).has(healthHost)) throw new Error("premium_health_host_invalid");
let closing = false;
let tickInFlight = false;
let heartbeatInFlight = false;
let lastCleanupAt = 0;
let lastReconciliationAt = 0;
let maintenanceFailureCount = 0;
let maintenanceRetryAt = 0;
let imageChild;
let imageInFlight = null;
let imageReady = false;
let imagePollTimer;
let imagePollInFlight = false;
let imageChildClosing = false;
let childRestartAttempt = 0;
// Opt-in only: keep the already-validated worker admission gate open during idle model unload.
const imageIdleSleepMs = parseImageIdleSleepMs(process.env.PREMIUM_IMAGE_IDLE_SLEEP_MS);
// Idle queue polling backs off exponentially, capped by the sweep interval, so Neon can suspend.
const idleSweepMs = parseIdleSweepMs(process.env.PREMIUM_IDLE_SWEEP_MS);
let imagePollDelayMs = IMAGE_POLL_FAST_MS;
let imageChildKnownWarm = false;
let imageChildWarm = false;
let imageChildIdleStopping = false;
let imageIdleSince = 0;
let imageCircuitOpen = false;
let lastDbOkAt = 0;
let lastHeartbeatAt = 0;
let lastKickTickAt = 0;
let lastSponsorAt = 0;

async function setImageReadiness(ready, circuitOpen) {
  imageReady = ready;
  if (circuitOpen !== null && circuitOpen !== undefined) imageCircuitOpen = circuitOpen;
  await pool.query(
    `UPDATE service_health SET image_ready = $1,
            image_circuit_open = COALESCE($2, image_circuit_open), updated_at = now()
      WHERE singleton = true`,
    [ready, circuitOpen ?? null],
  ).catch(() => undefined);
}

function scheduleImagePoll(delayMs = 30_000) {
  if (closing || imagePollTimer) return;
  imagePollTimer = setTimeout(() => {
    imagePollTimer = undefined;
    void pollImageQueue();
  }, delayMs);
}

// Any signal that work may exist (HTTP traffic, child lifecycle, found work) collapses the backoff.
function resetImagePoll() {
  imagePollDelayMs = IMAGE_POLL_FAST_MS;
  if (imagePollTimer) {
    clearTimeout(imagePollTimer);
    imagePollTimer = undefined;
  }
  scheduleImagePoll(IMAGE_POLL_FAST_MS);
}

// One wake cycle replaces the old fixed 5s/15s/30s/60s database timers that kept Neon compute
// permanently active: real traffic (which already flows through this process) or the idle sweep
// triggers an immediate queue poll plus opportunistic maintenance. Traffic collapses the poll
// backoff because a user is waiting; the sweep keeps it, or every sweep would restart a ~17
// minute climb of sub-five-minute poll gaps and the compute would rarely suspend.
function wake({ collapseBackoff = true } = {}) {
  if (closing) return;
  const now = Date.now();
  if (collapseBackoff) {
    resetImagePoll();
  } else {
    if (imagePollTimer) {
      clearTimeout(imagePollTimer);
      imagePollTimer = undefined;
    }
    scheduleImagePoll(Math.min(imagePollDelayMs, 5_000));
  }
  if (now - lastKickTickAt >= 5_000) {
    lastKickTickAt = now;
    void tick();
  }
  if (process.env.SPONSOR_RUNTIME_ENABLED === "true" && now - lastSponsorAt >= 60_000) {
    lastSponsorAt = now;
    void sponsorshipMaintenance();
  }
}

function clearImageWorkTimeout(work) {
  if (work?.timeout) clearTimeout(work.timeout);
}

async function expireHungImageWork(work) {
  if (!imageInFlight || imageInFlight.id !== work.id || imageInFlight.leaseToken !== work.leaseToken) return;
  const child = imageChild;
  child?.kill("SIGTERM");
  const killTimer = setTimeout(() => child?.kill("SIGKILL"), 2_000);
  await new Promise((resolve) => setTimeout(resolve, 2_050));
  clearTimeout(killTimer);
  await failImageLease({ kind: work.kind, id: work.id, leaseToken: work.leaseToken, safeCode: "image_worker_timeout" }).catch(() => undefined);
  if (imageInFlight?.id === work.id) imageInFlight = null;
}

async function startImageChild() {
  if (closing || imageChild || imageChildClosing) return;
  const health = await pool.query(
    `SELECT h.image_circuit_open, a.cost_breach
       FROM service_health h CROSS JOIN image_admission_state a
      WHERE h.singleton = true AND a.singleton = true`,
  ).catch(() => ({ rows: [{ image_circuit_open: true, cost_breach: true }] }));
  if (health.rows[0]?.image_circuit_open || health.rows[0]?.cost_breach) return;
  if (!imageChildKnownWarm) imageReady = false;
  const childPath = fileURLToPath(new URL("./image-child.mjs", import.meta.url));
  const child = fork(childPath, [], { stdio: ["ignore", "inherit", "inherit", "ipc"] });
  imageChildWarm = false;
  imageChild = child;
  child.on("message", (message) => {
    if (!message || typeof message !== "object") return;
    if (message.type === "ready") {
      childRestartAttempt = 0;
      imageChildKnownWarm = true;
      imageChildWarm = true;
      imageIdleSince = Date.now();
      void setImageReadiness(true, null);
      imagePollDelayMs = IMAGE_POLL_FAST_MS;
      scheduleImagePoll(IMAGE_POLL_FAST_MS);
      return;
    }
    if (message.type === "startup_failed") {
      void setImageReadiness(false, null);
      return;
    }
    if (message.type === "work_finished" && imageInFlight && message.id === imageInFlight.id && message.leaseToken === imageInFlight.leaseToken) {
      clearImageWorkTimeout(imageInFlight);
      imageInFlight = null;
      imagePollDelayMs = 5_000;
      scheduleImagePoll(5_000);
    }
  });
  child.on("exit", (code, signal) => {
    const idleStopped = imageChildIdleStopping && !imageInFlight;
    if (imageChild === child) imageChild = undefined;
    imageChildWarm = false;
    imageChildIdleStopping = false;
    if (idleStopped && !closing) {
      // Warmup succeeded earlier: readiness means jobs can still be admitted and wake the child.
      imagePollDelayMs = IMAGE_POLL_FAST_MS;
      scheduleImagePoll(IMAGE_POLL_FAST_MS);
      return;
    }
    imageIdleSince = 0;
    void setImageReadiness(false, null);
    const work = imageInFlight;
    if (work) {
      clearImageWorkTimeout(work);
      imageInFlight = null;
      void failImageLease({ kind: work.kind, id: work.id, leaseToken: work.leaseToken, safeCode: signal ? "image_worker_killed" : "image_worker_crash" }).catch(() => undefined);
    }
    if (closing || imageChildClosing || (code === 0 && !work)) return;
    imageChildClosing = true;
    void (async () => {
      await pool.query("INSERT INTO image_worker_crashes (safe_code) VALUES ($1)", [signal ? "image_worker_killed" : "image_worker_crash"]).catch(() => undefined);
      const count = await pool.query("SELECT count(*)::int AS count FROM image_worker_crashes WHERE occurred_at >= now() - interval '1 hour'").catch(() => ({ rows: [{ count: 3 }] }));
      const open = Number(count.rows[0]?.count ?? 3) >= 3;
      await setImageReadiness(false, open);
      if (!open && !closing) {
        childRestartAttempt += 1;
        const delay = Math.min(60_000, 5_000 * (2 ** Math.min(childRestartAttempt - 1, 3)));
        setTimeout(() => {
          imageChildClosing = false;
          void startImageChild();
        }, delay);
      }
    })().finally(() => { if (imageChildClosing && imageReady) imageChildClosing = false; });
  });
  child.on("error", () => undefined);
}

async function pollImageQueue() {
  if (imagePollInFlight || closing) return;
  imagePollInFlight = true;
  try {
    if (imageChildIdleStopping) {
      scheduleImagePoll(1_000);
      return;
    }
    if (imageIdleSleepMs > 0 && imageChildKnownWarm && imageReady && !imageChild) {
      // Queue polling continues in the lightweight parent; no new public endpoint or secret.
      const pending = await pool.query(`SELECT (
        EXISTS (SELECT 1 FROM image_jobs WHERE state = 'queued')
        OR EXISTS (SELECT 1 FROM image_renders WHERE state = 'queued')
      ) AS has_work`);
      lastDbOkAt = Date.now();
      if (pending.rows[0]?.has_work) {
        imagePollDelayMs = IMAGE_POLL_FAST_MS;
        await startImageChild();
        scheduleImagePoll(IMAGE_POLL_FAST_MS);
      } else {
        imagePollDelayMs = nextImagePollDelayMs(imagePollDelayMs, { maxMs: idleSweepMs });
        scheduleImagePoll(imagePollDelayMs);
      }
      return;
    }
    if (!canDispatchImageWork({ admissionReady: imageReady, childWarm: imageChildWarm, connected: Boolean(imageChild?.connected), hasWork: Boolean(imageInFlight), maintenanceInFlight: tickInFlight })) {
      scheduleImagePoll(imageReady ? 1_000 : 30_000);
      return;
    }
    const work = await claimNextImageWork({ pool });
    lastDbOkAt = Date.now();
    if (!work) {
      if (!imageIdleSince) imageIdleSince = Date.now();
      if (shouldSleepImageChild({ idleSleepMs: imageIdleSleepMs, idleSince: imageIdleSince, now: Date.now(), hasWork: Boolean(imageInFlight) })) {
        imageChildIdleStopping = true;
        imageChild?.kill("SIGTERM");
        imagePollDelayMs = IMAGE_POLL_FAST_MS;
        scheduleImagePoll(IMAGE_POLL_FAST_MS);
        return;
      }
      imagePollDelayMs = nextImagePollDelayMs(imagePollDelayMs, { maxMs: idleSweepMs });
      scheduleImagePoll(imagePollDelayMs);
      return;
    }
    imagePollDelayMs = IMAGE_POLL_FAST_MS;
    imageIdleSince = 0;
    imageInFlight = { ...work, timeout: undefined };
    imageChild.send({ type: "process", kind: work.kind, id: work.id, leaseToken: work.leaseToken });
    imageInFlight.timeout = setTimeout(() => void expireHungImageWork(work), 90_000);
  } catch {
    scheduleImagePoll(30_000);
  } finally {
    imagePollInFlight = false;
  }
}

async function heartbeat() {
  if (heartbeatInFlight || closing) return;
  heartbeatInFlight = true;
  try {
    await pool.query(
      `INSERT INTO service_health (singleton, parent_heartbeat_at, image_ready, image_circuit_open, safe_version, updated_at)
       VALUES (true, now(), false, false, $1, now())
       ON CONFLICT (singleton) DO UPDATE SET
         parent_heartbeat_at = now(), safe_version = EXCLUDED.safe_version, updated_at = now()`,
      [safeVersion],
    );
    lastDbOkAt = Date.now();
  } finally {
    heartbeatInFlight = false;
  }
}

async function tick() {
  if (tickInFlight || closing || Date.now() < maintenanceRetryAt) return;
  tickInFlight = true;
  const now = new Date();
  try {
    // The heartbeat piggybacks on wake cycles (traffic or sweep) instead of a fixed 30s timer.
    if (now.getTime() - lastHeartbeatAt >= 60_000) {
      lastHeartbeatAt = now.getTime();
      await heartbeat().catch(() => undefined);
    }
    await processBillingInbox({ pool, provider, config: billingConfig, now });
    await expireStaleImageLeases({ pool, now, limit: 10 }).catch(() => undefined);
    if (now.getTime() - lastReconciliationAt >= 60 * 60_000) {
      await reconcileStaleSubscriptions({ pool, provider, config: billingConfig, now, limit: 50 });
      lastReconciliationAt = now.getTime();
    }
    if (now.getTime() - lastCleanupAt >= 5 * 60_000) {
      await pruneBillingRows(pool, { now, limit: 100 });
      await pool.query("UPDATE checkout_attempts SET status = 'expired', checkout_url = NULL, updated_at = now() WHERE status = 'pending' AND expires_at <= now()");
      await runImageMaintenance({ pool, storage: imageStorage, now, limit: 100 });
      lastCleanupAt = now.getTime();
    }
    maintenanceFailureCount = 0;
    maintenanceRetryAt = 0;
    lastDbOkAt = Date.now();
  } catch {
    const delays = [15_000, 30_000, 60_000];
    const retryDelay = delays[Math.min(maintenanceFailureCount, delays.length - 1)];
    maintenanceFailureCount += 1;
    maintenanceRetryAt = Date.now() + retryDelay;
  } finally {
    tickInFlight = false;
  }
}

const apiGateway = createApiGateway();
const stopResourceMetrics = startResourceMetrics();
const server = createServer(async (request, response) => {
  if (apiGateway && (request.url ?? "").startsWith("/api/")) {
    await apiGateway(request, response);
    // Every enqueue, upload completion and billing webhook already executes in this process;
    // real traffic is the queue wake signal, so no fixed-interval database polling is needed.
    wake();
    return;
  }
  if (request.method !== "GET" || request.url !== "/health") {
    response.writeHead(404, { "Cache-Control": "no-store", "Content-Type": "application/json; charset=utf-8" }).end(JSON.stringify({ error: "not_found" }));
    return;
  }
  // Report process state from memory. A database-backed health check would itself keep
  // Neon compute permanently awake; external observers can use lastDbOkAgoMs for DB health.
  response.writeHead(200, { "Cache-Control": "no-store", "Content-Type": "application/json; charset=utf-8" }).end(JSON.stringify({
    ok: true,
    parent: "ready",
    imageReady: imageReady === true,
    imageCircuitOpen: imageCircuitOpen === true,
    version: safeVersion,
    release: releaseProvenance,
    lastDbOkAgoMs: lastDbOkAt ? Date.now() - lastDbOkAt : null,
    idleSweepMs,
    uptimeSec: Math.round(process.uptime()),
  }));
});

server.requestTimeout = 30000;
server.headersTimeout = 15000;
await new Promise((resolve, reject) => {
  server.once("error", reject);
  server.listen(healthPort, healthHost, () => {
    server.off("error", reject);
    resolve();
  });
});
await heartbeat().catch(() => undefined);
lastHeartbeatAt = Date.now();
void startImageChild();
process.stdout.write(`Premium parent health endpoint listening on ${healthPort}\n`);

// Network-only sponsorship work must not hold tickInFlight, which gates image dispatch.
let sponsorInFlight = false;
async function sponsorshipMaintenance() {
  if (sponsorInFlight || closing || process.env.SPONSOR_RUNTIME_ENABLED !== "true") return;
  sponsorInFlight = true;
  try {
    const { sponsorTick } = await import("../api/_lib/sponsorship/maintenance.ts");
    await sponsorTick(pool);
  } catch {
    // The durable job row retains a safe failure code; the next timer retries the claim.
  } finally {
    sponsorInFlight = false;
  }
}

// The idle sweep is the only fixed-interval database activity: one wake cycle per sweep
// (heartbeat, billing inbox, lease expiry, queue check). Real traffic wakes the same cycle
// immediately, so the sweep exists only to catch work that arrives without any HTTP signal.
const sweepTimer = setInterval(() => {
  if (closing) return;
  process.stdout.write(JSON.stringify({ event: "idle_sweep", intervalMs: idleSweepMs }) + "\n");
  lastKickTickAt = 0;
  lastSponsorAt = 0;
  wake({ collapseBackoff: false });
}, idleSweepMs);
void tick();
void sponsorshipMaintenance();

async function close() {
  if (closing) return;
  closing = true;
  stopResourceMetrics();
  clearInterval(sweepTimer);
  if (imagePollTimer) clearTimeout(imagePollTimer);
  imageChildClosing = true;
  clearImageWorkTimeout(imageInFlight);
  imageChild?.kill("SIGTERM");
  await new Promise((resolve) => server.close(() => resolve()));
  if (apiGateway) await (await import("../api/_lib/db.ts")).closeDatabasePool();
  await pool.end();
}

process.once("SIGINT", () => void close().finally(() => process.exit(0)));
process.once("SIGTERM", () => void close().finally(() => process.exit(0)));
