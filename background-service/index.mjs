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
import { needsImageHeartbeat, requestWake } from "./api-wake-policy.mjs";
import { nextMaintenanceDelay } from "./maintenance-deadlines.mjs";
import { createApiGateway } from "./api-gateway.mjs";
import { startResourceMetrics } from "./resource-metrics.mjs";
import { parseImageIdleSleepMs, canDispatchImageWork, IMAGE_POLL_FAST_MS } from "./image-idle-policy.mjs";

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
pool.on("error", error => recordDatabaseFailure(error));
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
let sponsorInFlight = false;
let heartbeatPromise;
let maintenanceTimer;
let maintenanceTimerAt = 0;
let imageIdleTimer;
let maintenanceRevision = 0;
let maintenanceTimerReason;
let requestedBilling = false;
let requestedSponsorship = false;
let lastCleanupAt = 0;
let lastReconciliationAt = 0;
let maintenanceFailureCount = 0;
let maintenanceRetryAt = 0;
let imageChild;
let imageInFlight = null;
let imageReady = false;
let imagePollTimer;
let imagePollAt = 0;
let imagePollInFlight = false;
let imagePollRequested = false;
let imageChildClosing = false;
let childRestartAttempt = 0;
// Opt-in only: keep the already-validated worker admission gate open during idle model unload.
const imageIdleSleepMs = parseImageIdleSleepMs(process.env.PREMIUM_IMAGE_IDLE_SLEEP_MS);
let imageChildKnownWarm = false;
let imageChildWarm = false;
let imageChildIdleStopping = false;
let imageIdleSince = 0;
let imageCircuitOpen = false;
let lastDbOkAt = 0;
let lastDbFailureAt = 0;
let lastDbFailureCode = null;
let lastDbObservation = "unknown";
const wakeCounts = {};
const wakeLogAt = {};

function recordDatabaseFailure(error) {
  const code = typeof error?.code === "string" ? error.code : "";
  if (!error?.severity && !/^(ECONN|EPIPE|ETIMEDOUT|EHOST|ENET|57P01|53000)/.test(code)) return;
  lastDbObservation = "error";
  lastDbFailureAt = Date.now();
  lastDbFailureCode = /^[A-Z0-9_]{1,20}$/.test(code) ? code : "database_error";
}

function recordWake(reason) {
  wakeCounts[reason] = (wakeCounts[reason] ?? 0) + 1;
  if (!wakeLogAt[reason] || Date.now() - wakeLogAt[reason] >= 5_000) {
    wakeLogAt[reason] = Date.now();
    console.log(JSON.stringify({ event: "parent_wake", reason, count: wakeCounts[reason] }));
  }
}
let lastHeartbeatAt = 0;
let lastKickTickAt = 0;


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
  if (closing) return;
  const at = Date.now() + delayMs;
  if (imagePollTimer && imagePollAt <= at) return;
  clearTimeout(imagePollTimer);
  imagePollAt = at;
  imagePollTimer = setTimeout(() => {
    imagePollTimer = undefined;
    void pollImageQueue();
  }, delayMs);
}

// A work signal advances an existing deadline, never postpones it.
function resetImagePoll() {
  imagePollRequested = true;
  clearTimeout(imageIdleTimer);
  imageIdleTimer = undefined;
  scheduleImagePoll(IMAGE_POLL_FAST_MS);
}

function wake({ image = false, billing = false, sponsorship = false, reason = "request" } = {}) {
  if (closing) return;
  maintenanceRevision++;
  recordWake(reason);
  if (image) resetImagePoll();
  requestedBilling ||= billing;
  requestedSponsorship ||= sponsorship;
  scheduleMaintenance(Math.max(0, 5_000 - (Date.now() - lastKickTickAt)), "request");
}

function scheduleIdleUnload() {
  if (!imageIdleSleepMs || !imageChildWarm || imageInFlight || imageIdleTimer) return;
  imageIdleTimer = setTimeout(() => {
    imageIdleTimer = undefined;
    if (closing || imageInFlight || !imageChildWarm) return;
    imageChildIdleStopping = true;
    imageChild?.kill("SIGTERM");
  }, Math.max(1, imageIdleSince + imageIdleSleepMs - Date.now()));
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
      recordWake("image_completion");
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
  if (closing) return;
  if (imagePollInFlight) { imagePollRequested = true; return; }
  imagePollRequested = false;
  imagePollInFlight = true;
  try {
    if (imageChildIdleStopping) {
      scheduleImagePoll(1_000);
      return;
    }
    if (imageIdleSleepMs > 0 && imageChildKnownWarm && imageReady && !imageChild) {
      // Queue polling continues in the lightweight parent; no new public endpoint or secret.
      const pending = await pool.query(`SELECT (
        EXISTS (SELECT 1 FROM image_jobs WHERE state = 'queued' AND due_at <= now())
        OR EXISTS (SELECT 1 FROM image_renders WHERE state = 'queued')
      ) AS has_work`);
      lastDbOkAt = Date.now(); lastDbObservation = "ok";
      if (pending.rows[0]?.has_work) {
          await startImageChild();
        scheduleImagePoll(IMAGE_POLL_FAST_MS);
      } else {
        await schedulePendingMaintenance();
      }
      return;
    }
    if (!canDispatchImageWork({ admissionReady: imageReady, childWarm: imageChildWarm, connected: Boolean(imageChild?.connected), hasWork: Boolean(imageInFlight), maintenanceInFlight: tickInFlight })) {
      if (imageReady && (imageInFlight || tickInFlight || imageChild)) scheduleImagePoll(1_000);
      return;
    }
    const work = await claimNextImageWork({ pool });
    lastDbOkAt = Date.now(); lastDbObservation = "ok";
    if (!work) {
      console.log(JSON.stringify({ event: "image_queue_check", foundWork: false }));
      if (!imageIdleSince) imageIdleSince = Date.now();
      scheduleIdleUnload();
      await schedulePendingMaintenance();
      return;
    }
    console.log(JSON.stringify({ event: "image_queue_check", foundWork: true }));
    clearTimeout(imageIdleTimer);
    imageIdleTimer = undefined;
    imageIdleSince = 0;
    imageInFlight = { ...work, timeout: undefined };
    imageChild.send({ type: "process", kind: work.kind, id: work.id, leaseToken: work.leaseToken });
    imageInFlight.timeout = setTimeout(() => void expireHungImageWork(work), 90_000);
  } catch (error) {
    recordDatabaseFailure(error);
    scheduleImagePoll(30_000);
  } finally {
    imagePollInFlight = false;
    if (imagePollRequested) scheduleImagePoll(IMAGE_POLL_FAST_MS);
  }
}

function heartbeat() {
  if (closing) return Promise.resolve();
  if (heartbeatPromise) return heartbeatPromise;
  heartbeatPromise = pool.query(
    `INSERT INTO service_health (singleton, parent_heartbeat_at, image_ready, image_circuit_open, safe_version, updated_at)
     VALUES (true, now(), false, false, $1, now())
     ON CONFLICT (singleton) DO UPDATE SET
       parent_heartbeat_at = now(), safe_version = EXCLUDED.safe_version, updated_at = now()`,
    [safeVersion],
  ).then(() => { lastDbOkAt = lastHeartbeatAt = Date.now(); lastDbObservation = "ok"; })
    .catch(error => { recordDatabaseFailure(error); throw error; })
    .finally(() => { heartbeatPromise = undefined; });
  return heartbeatPromise;
}

function scheduleMaintenance(delayMs, reason = "retry") {
  if (closing) return;
  const at = Date.now() + Math.max(1_000, delayMs);
  if (maintenanceTimer && maintenanceTimerAt <= at) return;
  clearTimeout(maintenanceTimer);
  maintenanceTimerAt = at;
  maintenanceTimerReason = reason;
  maintenanceTimer = setTimeout(() => {
    maintenanceTimer = undefined;
    if (reason !== "request") { recordWake(reason); resetImagePoll(); }
    void tick({ requestedOnly: reason === "request" });
  }, at - Date.now());
}

// Schedule actual durable work, not empty periodic database polls. Database-relative
// delays avoid clock skew; processing leases also recover after a parent restart.
async function schedulePendingMaintenance() {
  const revision = maintenanceRevision;
  const delay = await nextMaintenanceDelay(pool, {
    billingEnabled: Boolean(provider && billingConfig),
    sponsorshipEnabled: process.env.SPONSOR_RUNTIME_ENABLED === "true", sponsorInFlight,
    cleanupNotBefore: lastCleanupAt + 5 * 60_000,
    reconciliationNotBefore: lastReconciliationAt + 60 * 60_000,
  });
  lastDbOkAt = Date.now(); lastDbObservation = "ok";
  if (revision === maintenanceRevision && maintenanceTimerReason === "deadline") {
    clearTimeout(maintenanceTimer);
    maintenanceTimer = undefined;
  }
  if (delay !== null) scheduleMaintenance(delay, "deadline");
}

async function tick({ requestedOnly = false } = {}) {
  if (closing) return;
  if (tickInFlight) { scheduleMaintenance(1_000, requestedOnly ? "request" : "retry"); return; }
  if (Date.now() < maintenanceRetryAt) { scheduleMaintenance(maintenanceRetryAt - Date.now()); return; }
  const billing = !requestedOnly || requestedBilling;
  const sponsorship = !requestedOnly || requestedSponsorship;
  requestedBilling = false;
  requestedSponsorship = false;
  lastKickTickAt = Date.now();
  tickInFlight = true;
  const now = new Date();
  let workCount = 0, cycleOk = false;
  try {
    // Refresh on actual deadline/recovery work, never on a fixed idle timer.
    if (!requestedOnly && now.getTime() - lastHeartbeatAt >= 60_000) {
      await heartbeat().catch(() => undefined);
    }
    if (billing) { const result = await processBillingInbox({ pool, provider, config: billingConfig, now }); workCount += result?.claimed ?? 0; }
    if (!requestedOnly) await expireStaleImageLeases({ pool, now, limit: 10 }).catch(() => undefined);
    if (!requestedOnly && now.getTime() - lastReconciliationAt >= 60 * 60_000) {
      const result = await reconcileStaleSubscriptions({ pool, provider, config: billingConfig, now, limit: 50 });
      workCount += result?.checked ?? 0;
      lastReconciliationAt = now.getTime();
    }
    if (!requestedOnly && now.getTime() - lastCleanupAt >= 5 * 60_000) {
      await pruneBillingRows(pool, { now, limit: 100 });
      await pool.query("UPDATE checkout_attempts SET status = 'expired', checkout_url = NULL, updated_at = now() WHERE status = 'pending' AND expires_at <= now()");
      const cleanup = await runImageMaintenance({ pool, storage: imageStorage, now, limit: 100 });
      workCount += cleanup?.processedItems ?? 0;
      lastCleanupAt = now.getTime();
    }
    if (!imageChild && !imageChildKnownWarm && !imageChildClosing) void startImageChild();
    if (sponsorship) void sponsorshipMaintenance();
    maintenanceFailureCount = 0;
    maintenanceRetryAt = 0;
    lastDbOkAt = Date.now(); lastDbObservation = "ok";
    cycleOk = true;
  } catch (error) {
    recordDatabaseFailure(error);
    const delays = [15_000, 30_000, 60_000];
    const retryDelay = delays[Math.min(maintenanceFailureCount, delays.length - 1)];
    maintenanceFailureCount += 1;
    maintenanceRetryAt = Date.now() + retryDelay;
  } finally {
    try {
      if (maintenanceRetryAt > Date.now()) scheduleMaintenance(maintenanceRetryAt - Date.now());
      else await schedulePendingMaintenance();
    } catch (error) { recordDatabaseFailure(error); scheduleMaintenance(30_000); cycleOk = false; }
    console.log(JSON.stringify({ event: "parent_maintenance", reason: requestedOnly ? "request" : "deadline_or_recovery", workCount, ok: cycleOk, elapsedMs: Date.now() - now.getTime() }));
    tickInFlight = false;
  }
}

const apiGateway = createApiGateway(process.env, {
  // Admission checks the persisted heartbeat. Await its refresh before the first
  // trusted request after idle; keep the existing readiness and circuit checks.
  beforeHandle: async request => {
    if (needsImageHeartbeat(request) && Date.now() - lastHeartbeatAt >= 60_000) await heartbeat();
  },
  afterHandle: request => {
    const work = requestWake(request);
    if (work) wake(work);
  },
});
const stopResourceMetrics = startResourceMetrics();
const server = createServer(async (request, response) => {
  if (apiGateway && (request.url ?? "").startsWith("/api/")) {
    await apiGateway(request, response);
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
    idleSweepMs: null,
    uptimeSec: Math.round(process.uptime()),
    processAlive: !closing,
    database: {
      lastObservedState: lastDbObservation,
      lastSuccessAt: lastDbOkAt ? new Date(lastDbOkAt).toISOString() : null,
      lastFailureAt: lastDbFailureAt ? new Date(lastDbFailureAt).toISOString() : null,
      lastFailureCode: lastDbFailureCode,
    },
    imageQueueParked: !imagePollTimer && !imagePollInFlight && !imageInFlight,
    nextMaintenanceAt: maintenanceTimer ? new Date(maintenanceTimerAt).toISOString() : null,
    wakeCounts: { ...wakeCounts },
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
void startImageChild();
process.stdout.write(`Premium parent health endpoint listening on ${healthPort}\n`);

// Network-only sponsorship work must not hold tickInFlight, which gates image dispatch.
async function sponsorshipMaintenance() {
  if (sponsorInFlight || closing || process.env.SPONSOR_RUNTIME_ENABLED !== "true") return;
  sponsorInFlight = true;
  try {
    const { sponsorTick } = await import("../api/_lib/sponsorship/maintenance.ts");
    await sponsorTick(pool);
  } catch {
    // Keep the durable maintenance lease/backoff; a failed cycle must be retried.
    scheduleMaintenance(5 * 60_000);

  } finally {
    sponsorInFlight = false;
    if (!closing) await schedulePendingMaintenance().catch(() => scheduleMaintenance(30_000));
  }
}

recordWake("startup");
void tick();
void sponsorshipMaintenance();

async function close() {
  if (closing) return;
  closing = true;
  stopResourceMetrics();
  clearTimeout(maintenanceTimer);
  clearTimeout(imageIdleTimer);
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
