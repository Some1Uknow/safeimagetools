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
import { parseImageIdleSleepMs, shouldSleepImageChild, canDispatchImageWork } from "./image-idle-policy.mjs";

const databaseUrl = process.env.DATABASE_UNPOOLED_URL ?? process.env.DATABASE_URL;
if (!databaseUrl) throw new Error("Set DATABASE_UNPOOLED_URL or DATABASE_URL before starting the Premium parent service.");
const parsedDatabaseUrl = new URL(databaseUrl);
if (parsedDatabaseUrl.protocol !== "postgres:" && parsedDatabaseUrl.protocol !== "postgresql:") {
  throw new Error("The Premium parent service requires PostgreSQL.");
}

const { Pool } = pg;
const pool = new Pool(databasePoolOptions(databaseUrl, 2));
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
let imageChildKnownWarm = false;
let imageChildWarm = false;
let imageChildIdleStopping = false;
let imageIdleSince = 0;

async function setImageReadiness(ready, circuitOpen) {
  imageReady = ready;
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
      scheduleImagePoll(1_000);
      return;
    }
    if (message.type === "startup_failed") {
      void setImageReadiness(false, null);
      return;
    }
    if (message.type === "work_finished" && imageInFlight && message.id === imageInFlight.id && message.leaseToken === imageInFlight.leaseToken) {
      clearImageWorkTimeout(imageInFlight);
      imageInFlight = null;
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
      scheduleImagePoll(1_000);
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
      if (pending.rows[0]?.has_work) await startImageChild();
      scheduleImagePoll(pending.rows[0]?.has_work ? 1_000 : 5_000);
      return;
    }
    if (!canDispatchImageWork({ admissionReady: imageReady, childWarm: imageChildWarm, connected: Boolean(imageChild?.connected), hasWork: Boolean(imageInFlight), maintenanceInFlight: tickInFlight })) {
      scheduleImagePoll(imageReady ? 1_000 : 30_000);
      return;
    }
    const work = await claimNextImageWork({ pool });
    if (!work) {
      if (!imageIdleSince) imageIdleSince = Date.now();
      if (shouldSleepImageChild({ idleSleepMs: imageIdleSleepMs, idleSince: imageIdleSince, now: Date.now(), hasWork: Boolean(imageInFlight) })) {
        imageChildIdleStopping = true;
        imageChild?.kill("SIGTERM");
        scheduleImagePoll(1_000);
        return;
      }
      scheduleImagePoll(5_000);
      return;
    }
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
  } finally {
    heartbeatInFlight = false;
  }
}

async function tick() {
  if (tickInFlight || closing || Date.now() < maintenanceRetryAt) return;
  tickInFlight = true;
  const now = new Date();
  try {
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
    return;
  }
  if (request.method !== "GET" || request.url !== "/health") {
    response.writeHead(404, { "Cache-Control": "no-store", "Content-Type": "application/json; charset=utf-8" }).end(JSON.stringify({ error: "not_found" }));
    return;
  }
  try {
    const result = await pool.query("SELECT parent_heartbeat_at, image_ready, image_circuit_open, safe_version FROM service_health WHERE singleton = true");
    const row = result.rows[0];
    const fresh = row && Date.now() - new Date(row.parent_heartbeat_at).getTime() <= 90_000;
    response.writeHead(fresh ? 200 : 503, { "Cache-Control": "no-store", "Content-Type": "application/json; charset=utf-8" }).end(JSON.stringify({
      ok: Boolean(fresh),
      parent: fresh ? "ready" : "stale",
      imageReady: row?.image_ready === true,
      imageCircuitOpen: row?.image_circuit_open === true,
      version: row?.safe_version ?? safeVersion,
      release: releaseProvenance,
    }));
  } catch {
    response.writeHead(503, { "Cache-Control": "no-store", "Content-Type": "application/json; charset=utf-8" }).end(JSON.stringify({ ok: false, parent: "unavailable" }));
  }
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
await heartbeat();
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
const sponsorTimer = setInterval(() => void sponsorshipMaintenance(), 60_000);
void sponsorshipMaintenance();

const heartbeatTimer = setInterval(() => void heartbeat().catch(() => undefined), 30_000);
const maintenanceTimer = setInterval(() => void tick(), 15_000);
void tick();

async function close() {
  if (closing) return;
  closing = true;
  stopResourceMetrics();
  clearInterval(heartbeatTimer);
  clearInterval(maintenanceTimer);
  clearInterval(sponsorTimer);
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
