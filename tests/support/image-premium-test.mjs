import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import pg from "pg";
import { applyMigrations } from "../../scripts/migrations.mjs";
import { configurePremiumTestEnvironment, startPremiumServer } from "./premium-server.mjs";

export function requireImageTestDatabase() {
  const raw = process.env.TEST_DATABASE_URL;
  if (!raw) throw new Error("Set TEST_DATABASE_URL to a local, explicitly test-marked PostgreSQL database.");
  const url = new URL(raw);
  const database = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (!/(?:^|[_-])test(?:$|[_-])/i.test(database) || url.searchParams.get("application_name") !== "premium-test") {
    throw new Error("Refusing Premium image tests: use a test-named database with application_name=premium-test.");
  }
  if (!new Set(["127.0.0.1", "localhost", "::1"]).has(url.hostname)) {
    throw new Error("Premium image tests require a loopback PostgreSQL host.");
  }
  for (const name of ["DATABASE_URL", "STAGING_DATABASE_URL", "PRODUCTION_DATABASE_URL", "VERCEL_DB_URL"]) {
    if (process.env[name] && process.env[name] === raw) throw new Error(`Refusing Premium image tests: TEST_DATABASE_URL matches ${name}.`);
  }
  return raw;
}

export async function prepareImagePremiumTest({ port = Number(process.env.PREMIUM_TEST_PORT ?? 4345), autoProcessImages = false, disableExternalBilling = false } = {}) {
  configurePremiumTestEnvironment({origin: `http://127.0.0.1:${port}`});
  const databaseUrl = requireImageTestDatabase();
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 2, connectionTimeoutMillis: 3_000, statement_timeout: 5_000 });
  await applyMigrations(pool);
  await pool.query(`
    TRUNCATE image_job_financial_audit, image_jobs, image_rate_counters, image_owner_limits,
      image_budget_periods, image_worker_crashes RESTART IDENTITY CASCADE
  `);
  await pool.query('TRUNCATE application_rate_limit, "rateLimit"');
  await pool.query("UPDATE image_admission_state SET pending_count = 0, retained_count = 0, cost_breach = false WHERE singleton = true");
  await pool.query("UPDATE service_health SET parent_heartbeat_at = now(), image_ready = true, image_circuit_open = false, safe_version = 'premium-image-test' WHERE singleton = true");
  const { createNativeImageProcessor } = await import("../../background-service/image-processor.mjs");
  const imageProcessor = await createNativeImageProcessor();
  const runtime = await startPremiumServer({ port, root: resolve("dist"), imageProcessor, autoProcessImages, disableExternalBilling });
  const database = await import("../../api/_lib/db.ts");

  return {
    pool,
    runtime,
    imageProcessor,
    baseURL: `http://127.0.0.1:${port}`,
    async close() {
      try {
        await runtime.close();
      } finally {
        await imageProcessor.release();
        await database.closeDatabasePool();
        await pool.end();
      }
    },
  };
}

export function cookieFromResponse(response) {
  const rows = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  return rows.map((value) => value.split(";", 1)[0]).filter(Boolean).join("; ");
}

export async function apiRequest(baseURL, path, { method = "POST", body, cookie, idempotencyKey, headers: extraHeaders = {}, origin = baseURL } = {}) {
  const headers = new Headers({ Connection: "close", ...extraHeaders });
  if (origin) headers.set("Origin", origin);
  if (cookie) headers.set("Cookie", cookie);
  if (idempotencyKey) headers.set("Idempotency-Key", idempotencyKey);
  let requestBody;
  if (body !== undefined) {
    requestBody = typeof body === "string" || body instanceof FormData ? body : JSON.stringify(body);
    if (typeof body !== "string" && !(body instanceof FormData)) headers.set("Content-Type", "application/json");
  }
  return fetch(new URL(path, baseURL), { method, headers, body: requestBody, redirect: "manual", cache: "no-store" });
}

export async function createVerifiedTestUser({ baseURL, runtime, label = "image", email = `premium-image-${label}-${randomUUID()}@example.test` }) {
  const database = await import("../../api/_lib/db.ts");
  await database.getDatabasePool().query('TRUNCATE application_rate_limit, "rateLimit"');
  const password = "Premium Image Test Passphrase 2026";
  const signup = await apiRequest(baseURL, "/api/auth/sign-up/email", {
    body: { name: `Premium Image ${label}`, email, password, callbackURL: "/account" },
  });
  assert.ok(signup.status < 400, `test signup returned ${signup.status}`);
  let emailMessage;
  for (let attempt = 0; attempt < 20 && !emailMessage; attempt += 1) {
    emailMessage = runtime.emails().find((message) => message.to === email && message.kind === "verify");
    if (!emailMessage) await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.ok(emailMessage, "test process captured the verification email");
  const verified = await fetch(emailMessage.url, { redirect: "manual" });
  assert.ok(verified.status < 400 || verified.status === 302, `verification returned ${verified.status}`);
  const login = await apiRequest(baseURL, "/api/auth/sign-in/email", {
    body: { email, password, callbackURL: "/account" },
  });
  assert.equal(login.status, 200, `test login returned ${login.status}`);
  const cookie = cookieFromResponse(login);
  assert.ok(cookie.includes("better-auth.session_token="));
  const result = await fetch(new URL("/api/auth/get-session", baseURL), { headers: { Cookie: cookie } });
  const session = await result.json();
  assert.equal(session.user.email, email);
  return { id: session.user.id, email, password, cookie };
}

export async function grantTestPremium(pool, userId, now = new Date()) {
  const anchor = new Date(now.getTime() - 10 * 24 * 60 * 60_000);
  const through = new Date(now.getTime() + 20 * 24 * 60 * 60_000);
  const customerId = `cus_image_test_${randomUUID().replaceAll("-", "")}`;
  const subscriptionId = `sub_image_test_${randomUUID().replaceAll("-", "")}`;
  await pool.query(
    `INSERT INTO billing_customers (user_id, customer_id, creation_state, billing_cycle_anchor_at)
     VALUES ($1, $2, 'ready', $3)`,
    [userId, customerId, anchor],
  );
  await pool.query(
    `INSERT INTO billing_subscriptions (
       provider_subscription_id, user_id, customer_id, product_id, plan, currency, provider_status,
       last_confirmed_paid_from, last_confirmed_paid_through, last_verified_at, provider_updated_at
     ) VALUES ($1, $2, $3, 'pdt_image_test', 'monthly', 'USD', 'active', $4, $5, $6, $6)`,
    [subscriptionId, userId, customerId, anchor, through, now],
  );
  const windowStart = new Date(anchor);
  const windowEnd = new Date(anchor);
  windowEnd.setUTCMonth(windowEnd.getUTCMonth() + 1);
  await pool.query(
    `INSERT INTO entitlement_periods (user_id, period_index, period_start, period_end)
     VALUES ($1, 0, $2, $3)`,
    [userId, windowStart, windowEnd],
  );
  return { customerId, subscriptionId, anchor, through };
}

export async function createGuestJob({ baseURL, action = "remove-background", cookie, idempotencyKey = randomUUID() }) {
  const response = await apiRequest(baseURL, "/api/images/create", { body: { action }, idempotencyKey, cookie });
  const body = await response.json();
  return { response, body, cookie: cookie ?? cookieFromResponse(response) };
}

export async function uploadAndSubmit({ baseURL, job, bytes, contentType = "image/jpeg", cookie, submitKey = randomUUID() }) {
  const form = new FormData();
  for (const [name, value] of Object.entries(job.body.data.upload.fields)) form.append(name, value);
  form.append("Content-Type", contentType);
  form.append("file", new Blob([bytes], { type: contentType }), "fixture.jpg");
  const uploaded = await fetch(job.body.data.upload.url, { method: "POST", body: form, headers: { Connection: "close" } });
  const submitted = await apiRequest(baseURL, "/api/images/submit", {
    body: { jobId: job.body.data.jobId }, cookie, idempotencyKey: submitKey,
  });
  return { uploaded, submitted, jobId: job.body.data.jobId, submitKey };
}

export async function processNextImageWork({ pool, runtime, imageProcessor, jobId }) {
  const { claimNextImageWork } = await import("../../api/_lib/image-jobs.ts");
  const { processClaimedImageWork } = await import("../../background-service/image-worker.mjs");
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const work = await claimNextImageWork({ pool });
    if (!work) return { work: null, result: null };
    const result = await processClaimedImageWork({ pool, storage: runtime.imageStorage, processor: imageProcessor, work });
    if (!jobId || (work.kind === "job" && work.id === jobId)) return { work, result };
  }
  throw new Error("image_test_queue_did_not_reach_requested_job");
}
