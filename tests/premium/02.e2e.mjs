import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium, webkit } from "@playwright/test";
import pg from "pg";
import { applyMigrations } from "../../scripts/migrations.mjs";
import { configurePremiumTestEnvironment, startPremiumServer } from "../support/premium-server.mjs";

const testPort = Number(process.env.PREMIUM_TEST_PORT ?? 4345);
configurePremiumTestEnvironment({ origin: `http://127.0.0.1:${testPort}` });
const rawDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!rawDatabaseUrl) throw new Error("Set TEST_DATABASE_URL to a local, explicitly test-marked PostgreSQL database.");
const databaseUrl = new URL(rawDatabaseUrl);
const databaseName = decodeURIComponent(databaseUrl.pathname.replace(/^\//, ""));
if (!/(?:^|[_-])test(?:$|[_-])/i.test(databaseName) || databaseUrl.searchParams.get("application_name") !== "premium-test" ||
    !new Set(["127.0.0.1", "localhost", "::1"]).has(databaseUrl.hostname)) {
  throw new Error("Refusing Premium browser tests: TEST_DATABASE_URL must be a test-named loopback database with application_name=premium-test.");
}
for (const name of ["DATABASE_URL", "STAGING_DATABASE_URL", "PRODUCTION_DATABASE_URL", "VERCEL_DB_URL"]) {
  if (process.env[name] && process.env[name] === rawDatabaseUrl) throw new Error(`Refusing Premium browser tests: TEST_DATABASE_URL matches ${name}.`);
}

const baseURL = process.env.BETTER_AUTH_URL;
const evidenceDirectory = resolve("specs/premium/evidence");
const { Pool } = pg;
const pool = new Pool({ connectionString: rawDatabaseUrl, max: 1, connectionTimeoutMillis: 3_000, statement_timeout: 5_000 });
Object.assign(process.env, {
  DODO_PAYMENTS_ENVIRONMENT: "test_mode",
  DODO_PAYMENTS_API_KEY: "premium-test-dodo-key",
  DODO_PAYMENTS_WEBHOOK_KEY: "premium-test-webhook-key",
  DODO_BUSINESS_ID: "biz_premium_test",
  DODO_PREMIUM_MONTHLY_PRODUCT_ID: "pdt_premium_monthly_test",
  DODO_PREMIUM_YEARLY_PRODUCT_ID: "pdt_premium_yearly_test",
  PREMIUM_SITE_ORIGIN: baseURL,
  PREMIUM_CHECKOUT_ENABLED: "true",
});
const productIds = { monthly: process.env.DODO_PREMIUM_MONTHLY_PRODUCT_ID, yearly: process.env.DODO_PREMIUM_YEARLY_PRODUCT_ID };
const businessId = process.env.DODO_BUSINESS_ID;
const customers = new Map();
let checkoutCreates = 0;

function asyncPage(items) {
  return { async *[Symbol.asyncIterator]() { for (const item of items) yield item; } };
}

function product(plan) {
  const yearly = plan === "yearly";
  const interval = yearly ? "Year" : "Month";
  return {
    product_id: productIds[plan],
    business_id: businessId,
    is_recurring: true,
    price: {
      type: "recurring_price",
      currency: "USD",
      price: yearly ? 1999 : 199,
      payment_frequency_count: 1,
      payment_frequency_interval: interval,
      subscription_period_count: 10,
      subscription_period_interval: "Year",
      discount: 0,
      purchasing_power_parity: false,
      trial_period_days: 0,
    },
  };
}

const provider = {
  products: { retrieve: async (id) => id === productIds.monthly ? product("monthly") : id === productIds.yearly ? product("yearly") : null },
  customers: {
    list: ({ email }) => asyncPage([...customers.values()].filter((customer) => customer.email === email)),
    create: async (body) => {
      const customer = {
        customer_id: `cus_${randomUUID().replaceAll("-", "")}`,
        business_id: businessId,
        email: body.email,
        name: body.name,
        metadata: body.metadata,
      };
      customers.set(customer.customer_id, customer);
      return customer;
    },
    retrieve: async (id) => customers.get(id),
    customerPortal: { create: async () => ({ link: "https://customer.dodopayments.com/portal/test" }) },
  },
  checkoutSessions: {
    create: async () => {
      checkoutCreates += 1;
      return { session_id: `cks_${randomUUID().replaceAll("-", "")}`, checkout_url: "https://test.checkout.dodopayments.com/session/premium-e2e" };
    },
  },
  subscriptions: { retrieve: async () => null },
  payments: { list: () => asyncPage([]), retrieve: async () => null },
  refunds: { retrieve: async () => null },
  disputes: { retrieve: async () => null },
  webhooks: { unwrap: (body, options) => {
    if (options?.headers?.["webhook-signature"] !== "premium-test-signature") throw new Error("bad signature");
    return JSON.parse(body);
  } },
};

function parseSetCookieHeaders(lines) {
  return lines.map((line) => line.split(";", 1)[0]).map((pair) => {
    const separator = pair.indexOf("=");
    return {
      name: pair.slice(0, separator),
      value: pair.slice(separator + 1),
      url: baseURL,
      sameSite: "Lax",
      httpOnly: /;\s*httponly/i.test(lines.find((line) => line.startsWith(pair)) ?? ""),
    };
  }).filter((cookie) => cookie.name && cookie.value);
}

let runtime;
let chromiumBrowser;
let webkitBrowser;

try {
  await stat(resolve("dist/account.html")).catch(() => {
    throw new Error("Build the static site before running Premium browser checks.");
  });
  await mkdir(evidenceDirectory, { recursive: true });
  const schema = await pool.query("SELECT to_regclass('public.premium_schema_migrations') AS ledger");
  if (!schema.rows[0].ledger) await applyMigrations(pool);
  await pool.query(`
    TRUNCATE TABLE "session", "account", "user", "verification", "rateLimit", application_rate_limit,
      auth_verification_token, billing_subscriptions, checkout_attempts, billing_events,
      billing_webhook_dedupes, entitlement_periods, billing_customers RESTART IDENTITY CASCADE
  `);
  const { setBillingProviderForTests } = await import("../../api/_lib/billing.ts");
  setBillingProviderForTests(provider);
  runtime = await startPremiumServer({ port: testPort, root: resolve("dist") });

  const email = `premium-browser-${randomUUID()}@example.test`;
  const password = "Premium Browser Passphrase 2026";
  const signup = await fetch(`${baseURL}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { Origin: baseURL, "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Premium Browser User", email, password, callbackURL: "/account" }),
  });
  assert.equal(signup.status, 200, await signup.clone().text());
  const message = runtime.emails().find((entry) => entry.to === email && entry.kind === "verify");
  assert.ok(message);
  const verification = await fetch(message.url, { redirect: "manual" });
  assert.ok(verification.status < 400 || verification.status === 302);
  const login = await fetch(`${baseURL}/api/auth/sign-in/email`, {
    method: "POST",
    headers: { Origin: baseURL, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password, callbackURL: "/account" }),
  });
  assert.equal(login.status, 200, await login.clone().text());
  const cookieLines = typeof login.headers.getSetCookie === "function" ? login.headers.getSetCookie() : [];
  const cookies = parseSetCookieHeaders(cookieLines);
  assert.ok(cookies.some((cookie) => cookie.name === "better-auth.session_token"));

  chromiumBrowser = await chromium.launch({ headless: true });
  const desktopContext = await chromiumBrowser.newContext({ viewport: { width: 1280, height: 900 } });
  await desktopContext.addCookies(cookies);
  const desktop = await desktopContext.newPage();
  await desktop.goto(`${baseURL}/account#premium`, { waitUntil: "networkidle" });
  await desktop.getByRole("heading", { name: "Your account" }).waitFor();
  await desktop.getByRole("heading", { name: "Premium", exact: true }).waitFor();
  await desktop.getByText("No active Premium plan").waitFor();
  assert.equal(await desktop.getByRole("button", { name: "Manage subscription" }).count(), 0);
  const initialStatus = await desktop.evaluate(async () => {
    const response = await fetch("/api/billing/status", { credentials: "same-origin", cache: "no-store" });
    return { status: response.status, cache: response.headers.get("cache-control"), body: await response.json() };
  });
  assert.equal(initialStatus.status, 200);
  assert.match(initialStatus.cache ?? "", /private, no-store/);
  assert.equal(initialStatus.body.data.premiumActive, false);
  assert.equal(initialStatus.body.data.usage.total, 0);

  const idempotencyKey = randomUUID();
  const concurrentResults = await desktop.evaluate(async (key) => Promise.all([1, 2].map(async () => {
    const response = await fetch("/api/billing/checkout", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "Idempotency-Key": key },
      body: JSON.stringify({ plan: "monthly" }),
    });
    return { status: response.status, body: await response.json() };
  })), idempotencyKey);
  assert.deepEqual(concurrentResults.map((result) => result.status), [200, 200]);
  assert.deepEqual(concurrentResults[0].body, concurrentResults[1].body);
  assert.match(concurrentResults[0].body.data.checkoutUrl, /^https:\/\/test\.checkout\.dodopayments\.com\//);
  assert.equal(checkoutCreates, 1);
  await desktop.screenshot({ path: resolve(evidenceDirectory, "02-account-chromium.png"), fullPage: true });

  webkitBrowser = await webkit.launch({ headless: true });
  const mobileContext = await webkitBrowser.newContext({
    viewport: { width: 320, height: 640 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  await mobileContext.addCookies(cookies);
  const mobile = await mobileContext.newPage();
  await mobile.goto(`${baseURL}/account#premium`, { waitUntil: "networkidle" });
  await mobile.getByText("No active Premium plan").waitFor();
  const dimensions = await mobile.evaluate(() => ({ viewport: document.documentElement.clientWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
  assert.ok(dimensions.document <= 320 && dimensions.body <= 320, JSON.stringify(dimensions));
  await mobile.screenshot({ path: resolve(evidenceDirectory, "02-account-webkit-320.png"), fullPage: true });

  process.stdout.write("B13 Chromium desktop: PASS; signed-in account shows local subscription state, no-store status, and no false Premium grant.\n");
  process.stdout.write("B02 Chromium desktop: PASS; concurrent browser checkout requests reuse one provider operation and approved test host.\n");
  process.stdout.write("B13 WebKit mobile 320px: PASS; account billing summary renders without horizontal overflow.\n");
} finally {
  if (webkitBrowser) await webkitBrowser.close().catch(() => undefined);
  if (chromiumBrowser) await chromiumBrowser.close().catch(() => undefined);
  if (runtime) await runtime.close().catch(() => undefined);
  await import("../../api/_lib/billing.ts").then((billing) => billing.setBillingProviderForTests(undefined)).catch(() => undefined);
  await import("../../api/_lib/db.ts").then((db) => db.closeDatabasePool());
  await pool.end();
}
