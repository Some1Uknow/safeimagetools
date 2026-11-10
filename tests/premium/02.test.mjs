import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import pg from "pg";
import { applyMigrations } from "../../scripts/migrations.mjs";
import { configurePremiumTestEnvironment, startPremiumServer } from "../support/premium-server.mjs";

const testPort = Number(process.env.PREMIUM_TEST_PORT ?? 4345);
configurePremiumTestEnvironment({origin: `http://127.0.0.1:${testPort}`});

function requireDisposableTestDatabase() {
  const raw = process.env.TEST_DATABASE_URL;
  if (!raw) throw new Error("Set TEST_DATABASE_URL to a local, explicitly test-marked PostgreSQL database.");
  const url = new URL(raw);
  const name = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (!/(?:^|[_-])test(?:$|[_-])/i.test(name) || url.searchParams.get("application_name") !== "premium-test") {
    throw new Error("Refusing Premium integration tests: use a test-named database with application_name=premium-test.");
  }
  if (!new Set(["127.0.0.1", "localhost", "::1"]).has(url.hostname)) {
    throw new Error("Premium integration tests require a loopback PostgreSQL host.");
  }
  for (const name of ["DATABASE_URL", "STAGING_DATABASE_URL", "PRODUCTION_DATABASE_URL", "VERCEL_DB_URL"]) {
    if (process.env[name] && process.env[name] === raw) throw new Error(`Refusing Premium tests: TEST_DATABASE_URL matches ${name}.`);
  }
  return raw;
}

// Anchor the historical event sequence to this run's wall clock. PostgreSQL
// queue due_at and checkout verification use real time; fixed dates would expire.
const scenarioOffsetMs = Date.now() - Date.UTC(2026, 9, 15);
function scenarioIso(value) { return new Date(Date.parse(value) + scenarioOffsetMs).toISOString(); }

const databaseUrl = requireDisposableTestDatabase();
const baseURL = process.env.BETTER_AUTH_URL;
const { Pool } = pg;
const pool = new Pool({ connectionString: databaseUrl, max: 2, connectionTimeoutMillis: 3_000, statement_timeout: 5_000 });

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

const productIds = {
  monthly: process.env.DODO_PREMIUM_MONTHLY_PRODUCT_ID,
  yearly: process.env.DODO_PREMIUM_YEARLY_PRODUCT_ID,
};
const businessId = process.env.DODO_BUSINESS_ID;
const checkoutConfig = {
  businessId,
  environment: "test_mode",
  monthlyProductId: productIds.monthly,
  yearlyProductId: productIds.yearly,
  siteOrigin: baseURL,
  checkoutEnabled: true,
  checkoutAccountAllowlist: ["*"],
};

const billing = await import("../../api/_lib/billing.ts");
const billingEvents = await import("../../api/_lib/billing-events.ts");
const entitlements = await import("../../api/_lib/entitlements.ts");
const maintenance = await import("../../background-service/maintenance.mjs");

function asyncPage(items) {
  return {
    async *[Symbol.asyncIterator]() {
      for (const item of items) yield item;
    },
  };
}

function makeProduct(plan) {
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

const providerState = {
  customers: new Map(),
  subscriptions: new Map(),
  payments: new Map(),
  products: new Map([[productIds.monthly, makeProduct("monthly")], [productIds.yearly, makeProduct("yearly")]]),
  calls: {
    productRetrieve: 0,
    customerCreate: 0,
    checkoutCreate: 0,
    checkoutRetrieve: 0,
    customerRetrieve: 0,
    portalCreate: 0,
    subscriptionRetrieve: 0,
    paymentRetrieve: 0,
    paymentList: 0,
  },
  checkoutDelayMs: 0,
  checkoutThrowAfterEffect: false,
  checkoutEffectCount: 0,
  lastCheckoutBody: null,
  sessions: new Map(),
};

const fakeProvider = {
  products: {
    retrieve: async (id) => {
      providerState.calls.productRetrieve += 1;
      const product = providerState.products.get(id);
      if (!product) throw Object.assign(new Error("missing product"), { status: 404 });
      return structuredClone(product);
    },
  },
  customers: {
    list: ({ email }) => asyncPage([...providerState.customers.values()].filter((customer) => customer.email === email)),
    create: async (body) => {
      providerState.calls.customerCreate += 1;
      const customer = {
        customer_id: `cus_${randomUUID().replaceAll("-", "")}`,
        business_id: businessId,
        email: body.email,
        name: body.name,
        metadata: structuredClone(body.metadata),
      };
      providerState.customers.set(customer.customer_id, customer);
      return structuredClone(customer);
    },
    retrieve: async (id) => {
      providerState.calls.customerRetrieve += 1;
      const customer = providerState.customers.get(id);
      if (!customer) throw Object.assign(new Error("missing customer"), { status: 404 });
      return structuredClone(customer);
    },
    customerPortal: {
      create: async () => {
        providerState.calls.portalCreate += 1;
        return { link: "https://customer.dodopayments.com/portal/test" };
      },
    },
  },
  checkoutSessions: {
    create: async (body) => {
      providerState.calls.checkoutCreate += 1;
      providerState.lastCheckoutBody = structuredClone(body);
      if (providerState.checkoutDelayMs) await new Promise((resolve) => setTimeout(resolve, providerState.checkoutDelayMs));
      providerState.checkoutEffectCount += 1;
      const result = {
        session_id: `cks_${randomUUID().replaceAll("-", "")}`,
        checkout_url: "https://test.checkout.dodopayments.com/session/premium-test",
      };
      providerState.sessions.set(result.session_id, {
        id: result.session_id,
        created_at: new Date().toISOString(),
        payment_status: null,
        payment_id: null,
      });
      if (providerState.checkoutThrowAfterEffect) throw new Error("network dropped after provider accepted creation");
      return result;
    },
    retrieve: async (id) => {
      providerState.calls.checkoutRetrieve += 1;
      const session = providerState.sessions.get(id);
      if (!session) throw Object.assign(new Error("missing checkout session"), { status: 404 });
      return structuredClone(session);
    },
  },
  subscriptions: {
    retrieve: async (id) => {
      providerState.calls.subscriptionRetrieve += 1;
      const subscription = providerState.subscriptions.get(id);
      if (!subscription) throw Object.assign(new Error("provider unavailable"), { status: 503 });
      return structuredClone(subscription);
    },
  },
  payments: {
    list: ({ subscription_id: subscriptionId }) => {
      providerState.calls.paymentList += 1;
      return asyncPage([...providerState.payments.values()].filter((payment) => payment.subscription_id === subscriptionId || payment.subscription_ids?.includes(subscriptionId)).map((payment) => {
        const summary = { ...payment };
        delete summary.business_id;
        delete summary.refund_status;
        delete summary.disputes;
        return summary;
      }));
    },
    retrieve: async (id) => {
      providerState.calls.paymentRetrieve += 1;
      const payment = providerState.payments.get(id);
      if (!payment) throw Object.assign(new Error("missing payment"), { status: 404 });
      return structuredClone(payment);
    },
  },
  refunds: { retrieve: async () => { throw Object.assign(new Error("missing refund"), { status: 404 }); } },
  disputes: { retrieve: async () => { throw Object.assign(new Error("missing dispute"), { status: 404 }); } },
  webhooks: {
    unwrap: (body, options) => {
      if (options?.headers?.["webhook-signature"] !== "premium-test-signature") throw new Error("invalid signature");
      return JSON.parse(body);
    },
  },
};

function resetProviderCalls() {
  for (const name of Object.keys(providerState.calls)) providerState.calls[name] = 0;
  providerState.checkoutDelayMs = 0;
  providerState.checkoutThrowAfterEffect = false;
  providerState.checkoutEffectCount = 0;
  providerState.lastCheckoutBody = null;
}

async function readJson(response) {
  return response.json().catch(() => null);
}

function cookieHeader(response) {
  const rows = typeof response.headers.getSetCookie === "function" ? response.headers.getSetCookie() : [];
  return rows.map((value) => value.split(";", 1)[0]).filter(Boolean).join("; ");
}

async function apiRequest(path, { method = "POST", body, cookie, idempotencyKey, origin = baseURL, raw = false, signature = "premium-test-signature" } = {}) {
  const headers = new Headers({ Connection: "close" });
  if (origin) headers.set("Origin", origin);
  if (cookie) headers.set("Cookie", cookie);
  if (idempotencyKey) headers.set("Idempotency-Key", idempotencyKey);
  let requestBody;
  if (raw) {
    requestBody = raw;
    headers.set("Content-Type", "application/json");
    headers.set("webhook-id", `wh_${randomUUID()}`);
    headers.set("webhook-signature", signature);
    headers.set("webhook-timestamp", String(Math.floor(Date.now() / 1000)));
  } else if (body !== undefined) {
    requestBody = JSON.stringify(body);
    headers.set("Content-Type", "application/json");
  }
  return fetch(new URL(path, baseURL), { method, headers, body: requestBody, redirect: "manual" });
}

async function clearRateLimits() {
  await pool.query("DELETE FROM application_rate_limit");
  await pool.query('DELETE FROM "rateLimit"');
}

let runtime;
const testUsers = new Map();

async function createVerifiedUser(label) {
  await clearRateLimits();
  const email = `premium-billing-${label}-${randomUUID()}@example.test`;
  const password = "Premium Billing Passphrase 2026";
  const signup = await apiRequest("/api/auth/sign-up/email", {
    body: { name: `Premium Billing ${label}`, email, password, callbackURL: "/account" },
  });
  const signupBody = await readJson(signup);
  assert.ok(signup.status < 400, JSON.stringify(signupBody));
  const message = runtime.emails().find((entry) => entry.to === email && entry.kind === "verify");
  assert.ok(message, "test process captured the generated verification email");
  const verified = await fetch(message.url, { redirect: "manual" });
  assert.ok(verified.status < 400 || verified.status === 302, `verification returned ${verified.status}`);
  const login = await apiRequest("/api/auth/sign-in/email", {
    body: { email, password, callbackURL: "/account" },
  });
  const loginBody = await readJson(login);
  assert.equal(login.status, 200, JSON.stringify(loginBody));
  const cookie = cookieHeader(login);
  assert.ok(cookie.includes("better-auth.session_token="));
  const user = await pool.query('SELECT id FROM "user" WHERE email = $1', [email]);
  assert.equal(user.rowCount, 1);
  const result = { id: user.rows[0].id, email, password, cookie };
  testUsers.set(label, result);
  return result;
}

function makeSubscription({
  id,
  customerId,
  plan = "monthly",
  status = "active",
  previousBillingDate = scenarioIso("2026-10-01T00:00:00.000Z"),
  nextBillingDate = scenarioIso("2026-11-01T00:00:00.000Z"),
  cancelAtNext = false,
  attemptId,
  userId,
} = {}) {
  const yearly = plan === "yearly";
  const interval = yearly ? "Year" : "Month";
  return {
    subscription_id: id,
    product_id: productIds[plan],
    customer: { customer_id: customerId },
    previous_billing_date: previousBillingDate,
    next_billing_date: nextBillingDate,
    status,
    currency: "USD",
    quantity: 1,
    trial_period_days: 0,
    on_demand: false,
    subscription_period_count: 10,
    subscription_period_interval: "Year",
    payment_frequency_count: 1,
    payment_frequency_interval: interval,
    recurring_pre_tax_amount: yearly ? 1999 : 199,
    created_at: new Date(Date.now() + 1_000).toISOString(),
    cancel_at_next_billing_date: cancelAtNext,
    metadata: {
      ...(userId ? { iloveimg_user_id: userId } : {}),
      ...(attemptId ? { iloveimg_attempt_id: attemptId } : {}),
    },
  };
}

function makePayment({ id, subscriptionId, createdAt = scenarioIso("2026-10-01T00:01:00.000Z"), refundStatus = null, disputes = [], status = "succeeded" } = {}) {
  return {
    payment_id: id,
    subscription_id: subscriptionId,
    subscription_ids: [subscriptionId],
    business_id: businessId,
    currency: "USD",
    status,
    is_multi_subscription: false,
    created_at: createdAt,
    refund_status: refundStatus,
    disputes,
  };
}

async function reconcile(subscriptionId, eventTimestamp, now = new Date(scenarioIso("2026-10-15T00:00:00.000Z"))) {
  return billingEvents.reconcileBillingEvent({
    event: {
      event_type: "subscription.active",
      provider_event_at: new Date(eventTimestamp),
      resource_type: "subscription",
      resource_id: subscriptionId,
      subscription_id: subscriptionId,
    },
    provider: fakeProvider,
    config: checkoutConfig,
    pool,
    now,
  });
}

async function setAccessBlockTests(user, subscriptionId, paymentId, nowValue, eventTimes) {
  const sub = providerState.subscriptions.get(subscriptionId);
  const payment = providerState.payments.get(paymentId);
  payment.refund_status = "full";
  await reconcile(subscriptionId, eventTimes.full, new Date(nowValue));
  assert.equal((await entitlements.getAccessSnapshot(pool, user.id, new Date(nowValue))).premiumActive, false,
    "a full current-period refund blocks access even if the subscription reads active");

  payment.refund_status = "partial";
  await reconcile(subscriptionId, eventTimes.partial, new Date(nowValue));
  assert.equal((await entitlements.getAccessSnapshot(pool, user.id, new Date(nowValue))).premiumActive, true,
    "a partial refund does not revoke the full subscription");

  payment.disputes = [{ dispute_id: "dp_test", dispute_status: "dispute_opened" }];
  await reconcile(subscriptionId, eventTimes.open, new Date(nowValue));
  assert.equal((await entitlements.getAccessSnapshot(pool, user.id, new Date(nowValue))).premiumActive, false,
    "an open dispute suspends access");

  payment.disputes = [{ dispute_id: "dp_test", dispute_status: "dispute_won" }];
  await reconcile(subscriptionId, eventTimes.won, new Date(nowValue));
  assert.equal((await entitlements.getAccessSnapshot(pool, user.id, new Date(nowValue))).premiumActive, true,
    "an authoritative dispute win clears only the dispute block");
  providerState.subscriptions.set(subscriptionId, sub);
}

test("Premium specification 02 integration gate", async (t) => {
  try {
    await applyMigrations(pool);
    const migrationRows = await pool.query("SELECT name FROM premium_schema_migrations ORDER BY name");
    assert.deepEqual(migrationRows.rows.map(({ name }) => name).filter((name) => /^00[1-3]-/.test(name)), [
      "001-auth.sql",
      "002-billing.sql",
      "003-billing-checkout-verification.sql",
    ]);
    await pool.query(`
      TRUNCATE TABLE "session", "account", "user", "verification", "rateLimit", application_rate_limit,
        auth_verification_token, billing_subscriptions, checkout_attempts, billing_events,
        billing_webhook_dedupes, entitlement_periods, billing_customers RESTART IDENTITY CASCADE
    `);
    runtime = await startPremiumServer({ port: testPort });
    billing.setBillingProviderForTests(fakeProvider);

    await t.test("B01 requires a verified session and rejects caller-selected payment details before provider work", async () => {
      resetProviderCalls();
      const anonymous = await apiRequest("/api/billing/checkout", { body: { plan: "monthly" }, idempotencyKey: randomUUID() });
      assert.equal(anonymous.status, 401);
      assert.deepEqual(providerState.calls, {
        productRetrieve: 0, customerCreate: 0, checkoutCreate: 0, checkoutRetrieve: 0,
        customerRetrieve: 0, portalCreate: 0, subscriptionRetrieve: 0, paymentRetrieve: 0, paymentList: 0,
      });

      const user = await createVerifiedUser("b01");
      process.env.PREMIUM_CHECKOUT_ACCOUNT_ALLOWLIST = "";
      billing.setBillingProviderForTests(fakeProvider);
      const hiddenForUser = await apiRequest("/api/billing/plans", { method: "GET", cookie: user.cookie });
      assert.equal((await readJson(hiddenForUser)).data.checkoutEnabled, false, "checkout stays hidden without a rollout account allowlist");
      const held = await apiRequest("/api/billing/checkout", { body: { plan: "monthly" }, cookie: user.cookie, idempotencyKey: randomUUID() });
      assert.equal(held.status, 403);
      assert.equal((await readJson(held)).error.code, "checkout_account_not_approved");
      assert.equal(providerState.calls.customerCreate, 0);
      assert.equal(providerState.calls.checkoutCreate, 0);
      process.env.PREMIUM_CHECKOUT_ACCOUNT_ALLOWLIST = "*";
      billing.setBillingProviderForTests(fakeProvider);

      await pool.query('UPDATE "user" SET "emailVerified" = false WHERE id = $1', [user.id]);
      const unverified = await apiRequest("/api/billing/checkout", { body: { plan: "monthly" }, cookie: user.cookie, idempotencyKey: randomUUID() });
      assert.equal(unverified.status, 403);
      await pool.query('UPDATE "user" SET "emailVerified" = true WHERE id = $1', [user.id]);

      for (const body of [
        { plan: "monthly", product_id: productIds.monthly },
        { plan: "yearly", customer_id: "cus_foreign" },
        { plan: "monthly", trial_period_days: 7 },
        { plan: "monthly", quantity: 2 },
        { plan: "invalid" },
      ]) {
        const response = await apiRequest("/api/billing/checkout", { body, cookie: user.cookie, idempotencyKey: randomUUID() });
        assert.ok(response.status === 400, `${JSON.stringify(body)} returned ${response.status}`);
      }
      assert.equal(providerState.calls.customerCreate, 0);
      assert.equal(providerState.calls.checkoutCreate, 0);
    });

    await t.test("B02 concurrent identical requests share one account attempt and one provider checkout", async () => {
      const user = await createVerifiedUser("b02");
      resetProviderCalls();
      providerState.checkoutDelayMs = 80;
      const key = randomUUID();
      const requests = await Promise.all([
        apiRequest("/api/billing/checkout", { body: { plan: "monthly" }, cookie: user.cookie, idempotencyKey: key }),
        apiRequest("/api/billing/checkout", { body: { plan: "monthly" }, cookie: user.cookie, idempotencyKey: key }),
      ]);
      const responses = await Promise.all(requests.map(async (response) => ({ status: response.status, body: await readJson(response) })));
      assert.deepEqual(responses.map(({ status }) => status), [200, 200], JSON.stringify(responses));
      assert.deepEqual(responses[0].body, responses[1].body);
      assert.equal(typeof responses[0].body?.data?.attemptId, "string");
      assert.equal(providerState.calls.customerCreate, 1);
      assert.equal(providerState.calls.checkoutCreate, 1);
      assert.deepEqual(providerState.lastCheckoutBody.product_cart, [{ product_id: productIds.monthly, quantity: 1 }]);
      assert.deepEqual(providerState.lastCheckoutBody.metadata, {
        iloveimg_user_id: user.id,
        iloveimg_attempt_id: responses[0].body.data.attemptId,
      });
      const saved = await pool.query("SELECT status, count(*) OVER ()::int AS total FROM checkout_attempts WHERE user_id = $1 AND idempotency_key = $2", [user.id, key]);
      assert.equal(saved.rowCount, 1);
      assert.equal(saved.rows[0].status, "pending");
      assert.equal(saved.rows[0].total, 1);
      assert.equal(providerState.lastCheckoutBody.subscription_data.trial_period_days, 0);
      assert.equal(providerState.lastCheckoutBody.billing_currency, "USD");
    });

    await t.test("B03 records an unknown checkout outcome and never repeats financial creation", async () => {
      const user = await createVerifiedUser("b03");
      resetProviderCalls();
      providerState.checkoutThrowAfterEffect = true;
      const key = randomUUID();
      const first = await apiRequest("/api/billing/checkout", { body: { plan: "yearly" }, cookie: user.cookie, idempotencyKey: key });
      assert.equal(first.status, 503);
      assert.equal((await readJson(first)).error.code, "checkout_outcome_unknown");
      const row = await pool.query("SELECT status, safe_error FROM checkout_attempts WHERE user_id = $1 AND idempotency_key = $2", [user.id, key]);
      assert.equal(row.rows[0].status, "unknown");
      assert.equal(row.rows[0].safe_error, "provider_checkout_outcome_unknown");
      const next = await apiRequest("/api/billing/checkout", { body: { plan: "yearly" }, cookie: user.cookie, idempotencyKey: key });
      assert.equal(next.status, 409);
      const alternateKey = await apiRequest("/api/billing/checkout", { body: { plan: "yearly" }, cookie: user.cookie, idempotencyKey: randomUUID() });
      assert.equal(alternateKey.status, 409, "an unknown attempt blocks a second sale under another idempotency key");
      assert.equal(providerState.calls.checkoutCreate, 1);
      assert.equal(providerState.checkoutEffectCount, 1);
      providerState.checkoutThrowAfterEffect = false;
    });

    await t.test("B04 commits minimal signed references before acknowledgement and deduplicates replays", async () => {
      const event = {
        business_id: businessId,
        type: "subscription.active",
        timestamp: scenarioIso("2026-10-10T00:00:00.000Z"),
        data: { subscription_id: "sub_webhook_minimal" },
      };
      const first = await billingEvents.enqueueVerifiedBillingEvent({
        webhookId: "wh_b04_deduped",
        event,
        expectedBusinessId: businessId,
        eventTimestamp: event.timestamp,
        pool,
      });
      const replay = await billingEvents.enqueueVerifiedBillingEvent({
        webhookId: "wh_b04_deduped",
        event,
        expectedBusinessId: businessId,
        eventTimestamp: event.timestamp,
        pool,
      });
      assert.deepEqual(first, { accepted: true, duplicate: false, dead: false });
      assert.deepEqual(replay, { accepted: true, duplicate: true, dead: false });
      const count = await pool.query("SELECT count(*)::int AS count FROM billing_events WHERE webhook_id = $1", ["wh_b04_deduped"]);
      assert.equal(count.rows[0].count, 1);

      const failingPool = {
        async connect() {
          const client = await pool.connect();
          return {
            query(sql, values) {
              if (String(sql).includes("INSERT INTO billing_events")) throw new Error("injected inbox insert failure");
              return client.query(sql, values);
            },
            release() { client.release(); },
          };
        },
      };
      await assert.rejects(() => billingEvents.enqueueVerifiedBillingEvent({
        webhookId: "wh_b04_rollback",
        event: { ...event, data: { subscription_id: "sub_rollback" } },
        expectedBusinessId: businessId,
        eventTimestamp: event.timestamp,
        pool: failingPool,
      }), /injected inbox insert failure/);
      const rolledBack = await pool.query("SELECT count(*)::int AS count FROM billing_webhook_dedupes WHERE webhook_id = $1", ["wh_b04_rollback"]);
      assert.equal(rolledBack.rows[0].count, 0, "the dedupe marker rolls back with a failed inbox insert");
    });

    await t.test("B05 rejects invalid signatures, ignores a foreign business, and never grants from a mismatched product", async () => {
      const event = {
        business_id: businessId,
        type: "subscription.active",
        timestamp: scenarioIso("2026-10-10T00:00:00.000Z"),
        data: { subscription_id: "sub_bad_product" },
      };
      const badSignature = await apiRequest("/api/dodo-webhook", { method: "POST", raw: JSON.stringify(event), signature: "bad" });
      assert.equal(badSignature.status, 401);
      const foreign = await apiRequest("/api/dodo-webhook", {
        method: "POST",
        raw: JSON.stringify({ ...event, business_id: "biz_other" }),
      });
      assert.equal(foreign.status, 200);
      const foreignStored = await pool.query("SELECT count(*)::int AS count FROM billing_events WHERE business_id = 'biz_other'");
      assert.equal(foreignStored.rows[0].count, 0);
      const malformed = await apiRequest("/api/dodo-webhook", {
        method: "POST",
        raw: JSON.stringify({ ...event, data: {} }),
      });
      assert.equal(malformed.status, 200);
      const dead = await pool.query("SELECT state, last_error_code FROM billing_events WHERE event_type = 'subscription.active' AND resource_id IS NULL ORDER BY received_at DESC LIMIT 1");
      assert.deepEqual(dead.rows[0], { state: "dead", last_error_code: "signed_event_missing_resource_id" });

      const user = await testUsers.get("b02");
      const mappedCustomer = [...providerState.customers.values()].find((customer) => customer.metadata.iloveimg_user_id === user.id);
      assert.ok(mappedCustomer);
      providerState.subscriptions.set("sub_bad_product", {
        ...makeSubscription({ id: "sub_bad_product", customerId: mappedCustomer.customer_id }),
        product_id: "pdt_unapproved",
      });
      await assert.rejects(() => reconcile("sub_bad_product", scenarioIso("2026-10-11T00:00:00.000Z")), (error) => error instanceof billingEvents.PermanentBillingEventError);
      const noGrant = await entitlements.getAccessSnapshot(pool, user.id, new Date(scenarioIso("2026-10-15T00:00:00.000Z")));
      assert.equal(noGrant.premiumActive, false);
      assert.equal(noGrant.usage.total, 0);
    });

    await t.test("declined initial payment ends checkout without confirming Premium", async () => {
      const user = await createVerifiedUser("declined_initial");
      const checkout = await apiRequest("/api/billing/checkout", { body: { plan: "monthly" }, cookie: user.cookie, idempotencyKey: randomUUID() });
      const attemptId = (await readJson(checkout)).data.attemptId;
      const mapping = await pool.query("SELECT customer_id FROM billing_customers WHERE user_id = $1", [user.id]);
      const id = "sub_declined_initial";
      providerState.subscriptions.set(id, { ...makeSubscription({ id, customerId: mapping.rows[0].customer_id, attemptId, userId: user.id }), status: "failed" });
      await reconcile(id, scenarioIso("2026-10-11T00:00:00.000Z"));
      const saved = await pool.query("SELECT status FROM checkout_attempts WHERE id = $1", [attemptId]);
      assert.equal(saved.rows[0].status, "failed");
      const status = await apiRequest(`/api/billing/checkout-status?attemptId=${attemptId}`, { method: "GET", cookie: user.cookie });
      assert.equal((await readJson(status)).data.state, "expired");
      assert.equal((await entitlements.getAccessSnapshot(pool, user.id, new Date())).premiumActive, false);
    });

    let premiumOwner;
    let ownerAttemptId;
    let subscriptionId;
    await t.test("B06 reconciles current provider state, fences reversed events, and preserves one account quota", async () => {
      premiumOwner = testUsers.get("b02");
      const attempt = await pool.query("SELECT id FROM checkout_attempts WHERE user_id = $1 AND status = 'pending' ORDER BY created_at DESC LIMIT 1", [premiumOwner.id]);
      ownerAttemptId = attempt.rows[0].id;
      const mapping = await pool.query("SELECT customer_id FROM billing_customers WHERE user_id = $1", [premiumOwner.id]);
      const customerId = mapping.rows[0].customer_id;
      subscriptionId = "sub_b06_owner";
      providerState.subscriptions.set(subscriptionId, makeSubscription({ id: subscriptionId, customerId, attemptId: ownerAttemptId, userId: premiumOwner.id }));
      const checkout = await pool.query("SELECT provider_session_id FROM checkout_attempts WHERE id = $1", [ownerAttemptId]);
      const checkoutSessionId = checkout.rows[0].provider_session_id;
      const checkoutSession = providerState.sessions.get(checkoutSessionId);
      const paymentId = `pay_${subscriptionId}`;
      providerState.payments.set(paymentId, {
        ...makePayment({ id: paymentId, subscriptionId }),
        checkout_session_id: checkoutSessionId,
        customer: { customer_id: customerId },
      });
      const pendingCheck = await apiRequest(`/api/billing/checkout-status?attemptId=${ownerAttemptId}`, { method: "GET", cookie: premiumOwner.cookie });
      assert.equal(pendingCheck.status, 200);
      assert.equal((await readJson(pendingCheck)).data.state, "pending");
      const cooldownCheck = await apiRequest(`/api/billing/checkout-status?attemptId=${ownerAttemptId}`, { method: "GET", cookie: premiumOwner.cookie });
      assert.equal((await readJson(cooldownCheck)).data.state, "pending");
      assert.equal(providerState.calls.checkoutRetrieve, 1, "a repeated status poll inside 30 seconds makes no provider call");

      checkoutSession.payment_status = "succeeded";
      checkoutSession.payment_id = paymentId;
      await pool.query("UPDATE checkout_attempts SET last_verification_requested_at = now() - interval '31 seconds' WHERE id = $1", [ownerAttemptId]);
      const confirmedCheck = await apiRequest(`/api/billing/checkout-status?attemptId=${ownerAttemptId}`, { method: "GET", cookie: premiumOwner.cookie });
      assert.equal(confirmedCheck.status, 200);
      assert.equal((await readJson(confirmedCheck)).data.state, "confirmed");
      let snapshot = await entitlements.getAccessSnapshot(pool, premiumOwner.id, new Date());
      assert.equal(snapshot.premiumActive, true);
      assert.equal(snapshot.plan, "monthly");
      assert.equal(snapshot.usage.total, 200);
      assert.equal(snapshot.accessFresh, true);
      const topUpStatus = await apiRequest("/api/billing/status", { method: "GET", cookie: premiumOwner.cookie });
      const topUpData = (await readJson(topUpStatus)).data;
      assert.equal(topUpData.checkoutEnabled, true, "active subscribers can buy credit packs");
      assert.equal(topUpData.checkoutBlocked, true, "another subscription remains blocked");
      const anchor = await pool.query("SELECT billing_cycle_anchor_at FROM billing_customers WHERE user_id = $1", [premiumOwner.id]);
      assert.equal(new Date(anchor.rows[0].billing_cycle_anchor_at).toISOString(), scenarioIso("2026-10-01T00:00:00.000Z"));
      const attemptRow = await pool.query("SELECT status FROM checkout_attempts WHERE id = $1", [ownerAttemptId]);
      assert.equal(attemptRow.rows[0].status, "confirmed");

      const portal = await apiRequest("/api/billing/portal", { body: {}, cookie: premiumOwner.cookie });
      assert.equal(portal.status, 200);
      assert.match((await readJson(portal)).data.portalUrl, /^https:\/\/customer\.dodopayments\.com\//);

      await pool.query("UPDATE entitlement_periods SET consumed = 7 WHERE user_id = $1 AND period_index = 0", [premiumOwner.id]);
      await reconcile(subscriptionId, scenarioIso("2026-10-09T23:59:00.000Z"));
      snapshot = await entitlements.getAccessSnapshot(pool, premiumOwner.id, new Date());
      assert.equal(snapshot.usage.used, 7);
      assert.equal(snapshot.usage.remaining, 193);
      const subscriptions = await pool.query("SELECT count(*)::int AS count FROM billing_subscriptions WHERE user_id = $1", [premiumOwner.id]);
      assert.equal(subscriptions.rows[0].count, 1);
    });

    await t.test("B07 uses clamped UTC monthly windows and carries the original anchor across repurchase", async () => {
      const jan31 = entitlements.currentEntitlementWindow("2024-01-31T12:30:00.000Z", "2024-02-29T12:30:00.000Z");
      assert.equal(jan31.periodIndex, 1);
      assert.equal(jan31.startsAt.toISOString(), "2024-02-29T12:30:00.000Z");
      assert.equal(jan31.endsAt.toISOString(), "2024-03-31T12:30:00.000Z");
      const nonLeap = entitlements.currentEntitlementWindow("2025-01-31T12:30:00.000Z", "2025-02-28T12:30:00.000Z");
      assert.equal(nonLeap.startsAt.toISOString(), "2025-02-28T12:30:00.000Z");
      assert.equal(nonLeap.endsAt.toISOString(), "2025-03-31T12:30:00.000Z");

      const anchorBefore = await pool.query("SELECT billing_cycle_anchor_at FROM billing_customers WHERE user_id = $1", [premiumOwner.id]);
      providerState.subscriptions.set(subscriptionId, makeSubscription({
        id: subscriptionId,
        customerId: [...providerState.customers.values()].find((customer) => customer.metadata.iloveimg_user_id === premiumOwner.id).customer_id,
        status: "expired",
        previousBillingDate: scenarioIso("2026-10-01T00:00:00.000Z"),
        nextBillingDate: scenarioIso("2026-11-01T00:00:00.000Z"),
      }));
      await reconcile(subscriptionId, scenarioIso("2026-11-02T00:00:00.000Z"), new Date(scenarioIso("2026-11-02T00:00:00.000Z")));
      const newId = "sub_b07_repurchase";
      const customerId = [...providerState.customers.values()].find((customer) => customer.metadata.iloveimg_user_id === premiumOwner.id).customer_id;
      providerState.subscriptions.set(newId, makeSubscription({
        id: newId,
        customerId,
        previousBillingDate: scenarioIso("2026-11-02T00:00:00.000Z"),
        nextBillingDate: scenarioIso("2026-12-02T00:00:00.000Z"),
      }));
      providerState.payments.set(`pay_${newId}`, makePayment({ id: `pay_${newId}`, subscriptionId: newId, createdAt: scenarioIso("2026-11-02T00:01:00.000Z") }));
      await reconcile(newId, scenarioIso("2026-11-02T00:02:00.000Z"), new Date(scenarioIso("2026-11-02T00:02:00.000Z")));
      subscriptionId = newId;
      const anchorAfter = await pool.query("SELECT billing_cycle_anchor_at FROM billing_customers WHERE user_id = $1", [premiumOwner.id]);
      assert.equal(anchorAfter.rows[0].billing_cycle_anchor_at.toISOString(), anchorBefore.rows[0].billing_cycle_anchor_at.toISOString());
      const periods = await pool.query("SELECT period_index, consumed FROM entitlement_periods WHERE user_id = $1 ORDER BY period_index", [premiumOwner.id]);
      assert.deepEqual(periods.rows.map((row) => [row.period_index, row.consumed]), [[0, 7]]);
      assert.equal((await entitlements.getAccessSnapshot(pool, premiumOwner.id, new Date(scenarioIso("2026-11-15T00:00:00.000Z")))).premiumActive, true);
    });

    await t.test("B08 respects cancel-through dates and does not extend access after a failed renewal", async () => {
      const customerId = [...providerState.customers.values()].find((customer) => customer.metadata.iloveimg_user_id === premiumOwner.id).customer_id;
      providerState.subscriptions.set(subscriptionId, makeSubscription({
        id: subscriptionId,
        customerId,
        status: "cancelled",
        cancelAtNext: true,
        previousBillingDate: scenarioIso("2026-11-02T00:00:00.000Z"),
        nextBillingDate: scenarioIso("2026-12-02T00:00:00.000Z"),
      }));
      await reconcile(subscriptionId, scenarioIso("2026-11-20T00:00:00.000Z"), new Date(scenarioIso("2026-11-20T00:00:00.000Z")));
      let snapshot = await entitlements.getAccessSnapshot(pool, premiumOwner.id, new Date(scenarioIso("2026-11-20T00:00:00.000Z")));
      assert.equal(snapshot.premiumActive, true);
      assert.equal(snapshot.cancelAtPeriodEnd, true);
      assert.equal(snapshot.paidThrough, scenarioIso("2026-12-02T00:00:00.000Z"));

      providerState.subscriptions.set(subscriptionId, makeSubscription({
        id: subscriptionId,
        customerId,
        status: "past_due",
        previousBillingDate: scenarioIso("2026-12-02T00:00:00.000Z"),
        nextBillingDate: scenarioIso("2027-01-02T00:00:00.000Z"),
      }));
      await reconcile(subscriptionId, scenarioIso("2026-12-03T00:00:00.000Z"), new Date(scenarioIso("2026-12-03T00:00:00.000Z")));
      snapshot = await entitlements.getAccessSnapshot(pool, premiumOwner.id, new Date(scenarioIso("2026-12-03T00:00:00.000Z")));
      assert.equal(snapshot.premiumActive, false);
      assert.equal(snapshot.paidThrough, scenarioIso("2026-12-02T00:00:00.000Z"));
    });

    await t.test("B09 applies full-refund and dispute policy without revoking partial refunds", async () => {
      const status = await pool.query("SELECT customer_id FROM billing_customers WHERE user_id = $1", [premiumOwner.id]);
      providerState.subscriptions.set(subscriptionId, makeSubscription({
        id: subscriptionId,
        customerId: status.rows[0].customer_id,
        previousBillingDate: scenarioIso("2026-12-02T00:00:00.000Z"),
        nextBillingDate: scenarioIso("2027-01-02T00:00:00.000Z"),
      }));
      const paymentId = `pay_${subscriptionId}_december`;
      providerState.payments.set(paymentId, makePayment({
        id: paymentId,
        subscriptionId,
        createdAt: scenarioIso("2026-12-02T00:01:00.000Z"),
      }));
      await reconcile(subscriptionId, scenarioIso("2026-12-04T00:00:00.000Z"), new Date(scenarioIso("2026-12-10T00:00:00.000Z")));
      await setAccessBlockTests(premiumOwner, subscriptionId, paymentId, scenarioIso("2026-12-10T00:00:00.000Z"), {
        full: scenarioIso("2026-12-05T00:00:00.000Z"),
        partial: scenarioIso("2026-12-06T00:00:00.000Z"),
        open: scenarioIso("2026-12-07T00:00:00.000Z"),
        won: scenarioIso("2026-12-08T00:00:00.000Z"),
      });
    });

    await t.test("cancelled history permits a new paid plan, while live contracts still block duplicates", async () => {
      const user = await createVerifiedUser("repurchase_cancelled");
      const first = await apiRequest("/api/billing/checkout", { body: { plan: "monthly" }, cookie: user.cookie, idempotencyKey: randomUUID() });
      const firstAttempt = (await readJson(first)).data.attemptId;
      const customerId = (await pool.query("SELECT customer_id FROM billing_customers WHERE user_id = $1", [user.id])).rows[0].customer_id;
      const oldId = "sub_repurchase_cancelled";
      providerState.subscriptions.set(oldId, makeSubscription({ id: oldId, customerId, status: "cancelled", attemptId: firstAttempt, userId: user.id }));
      await reconcile(oldId, scenarioIso("2026-10-12T00:00:00.000Z"));
      await pool.query("UPDATE checkout_attempts SET status = 'expired' WHERE id = $1", [firstAttempt]);
      await pool.query("UPDATE billing_subscriptions SET last_confirmed_paid_through = now() + interval '1 hour' WHERE provider_subscription_id = $1", [oldId]);
      const stillPaid = await apiRequest("/api/billing/checkout", { body: { plan: "yearly" }, cookie: user.cookie, idempotencyKey: randomUUID() });
      assert.equal(stillPaid.status, 409, "cancelled but unexpired paid access blocks a second checkout");
      await pool.query("UPDATE billing_subscriptions SET last_confirmed_paid_through = now() - interval '1 hour' WHERE provider_subscription_id = $1", [oldId]);
      const next = await apiRequest("/api/billing/checkout", { body: { plan: "yearly" }, cookie: user.cookie, idempotencyKey: randomUUID() });
      assert.equal(next.status, 200);
      const attemptId = (await readJson(next)).data.attemptId;
      const newId = "sub_repurchase_yearly";
      providerState.subscriptions.set(newId, makeSubscription({ id: newId, customerId, plan: "yearly", attemptId, userId: user.id }));
      providerState.payments.set(`pay_${newId}`, makePayment({ id: `pay_${newId}`, subscriptionId: newId }));
      await reconcile(newId, scenarioIso("2026-10-13T00:00:00.000Z"));
      assert.equal((await pool.query("SELECT status FROM checkout_attempts WHERE id=$1", [attemptId])).rows[0].status, "confirmed");
      assert.equal((await pool.query("SELECT count(*)::int AS count FROM billing_subscriptions WHERE user_id=$1", [user.id])).rows[0].count, 2, "cancelled history is retained");
      await pool.query("UPDATE billing_subscriptions SET updated_at = now() + interval '1 hour' WHERE provider_subscription_id = $1", [oldId]);
      const current = await entitlements.getAccessSnapshot(pool, user.id, new Date(scenarioIso("2026-10-15T00:00:00.000Z")));
      assert.equal(current.plan, "yearly", "later updates to cancelled history do not hide the active yearly plan");
      assert.equal(current.premiumActive, true);
      assert.equal(current.usage.total, 200);
      await pool.query("UPDATE billing_subscriptions SET last_confirmed_paid_through = now() - interval '1 hour' WHERE provider_subscription_id = $1", [newId]);
      const duplicate = await apiRequest("/api/billing/checkout", { body: { plan: "monthly" }, cookie: user.cookie, idempotencyKey: randomUUID() });
      assert.equal(duplicate.status, 409, "a renewable active contract blocks checkout even when paid-through is stale");
    });

    await t.test("B10/B11 real sandbox purchase and cancellation remain provider release gates", async () => {
      assert.equal(providerState.calls.checkoutCreate > 0, true, "local checkout fake only proves application behavior");
      assert.equal((await pool.query("SELECT count(*)::int AS count FROM billing_subscriptions")).rows[0].count > 0, true);
      // No local fake is presented as a real Dodo sandbox purchase or portal cancellation.
    });

    await t.test("B12 bounds worker claims, records retry backoff, and dead-letters after five retries", async () => {
      await pool.query("UPDATE billing_events SET state = 'done', completed_at = now() WHERE state IN ('pending', 'processing')");
      const ids = Array.from({ length: 12 }, (_, index) => `wh_b12_${index}`);
      for (const id of ids) {
        await pool.query(
          `INSERT INTO billing_events (webhook_id, business_id, event_type, provider_event_at, resource_type, resource_id, subscription_id, due_at)
           VALUES ($1, $2, 'subscription.active', now(), 'subscription', $3, $3, now() - interval '1 minute')`,
          [id, businessId, `sub_${id}`],
        );
      }
      const failingProvider = {
        ...fakeProvider,
        subscriptions: { retrieve: async () => { throw Object.assign(new Error("provider busy"), { status: 503 }); } },
      };
      const firstTick = await maintenance.processBillingInbox({ pool, provider: failingProvider, config: checkoutConfig });
      assert.equal(firstTick.claimed, 10);
      assert.equal(firstTick.retried, 10);
      const afterTick = await pool.query("SELECT count(*)::int AS count FROM billing_events WHERE webhook_id LIKE 'wh_b12_%' AND attempts = 1 AND due_at > now()");
      assert.equal(afterTick.rows[0].count, 10);
      await pool.query("UPDATE billing_events SET state = 'done', completed_at = now() WHERE webhook_id LIKE 'wh_b12_%'");

      const retryId = "wh_b12_dead";
      await pool.query(
        `INSERT INTO billing_events (webhook_id, business_id, event_type, provider_event_at, resource_type, resource_id, subscription_id, due_at)
         VALUES ($1, $2, 'subscription.active', now(), 'subscription', $3, $3, now())`,
        [retryId, businessId, "sub_b12_dead"],
      );
      for (let attempt = 1; attempt <= 6; attempt += 1) {
        await pool.query("UPDATE billing_events SET due_at = now() - interval '1 minute' WHERE webhook_id = $1", [retryId]);
        const tick = await maintenance.processBillingInbox({ pool, provider: failingProvider, config: checkoutConfig });
        assert.equal(tick.claimed, 1);
      }
      const dead = await pool.query("SELECT state, attempts, last_error_code FROM billing_events WHERE webhook_id = $1", [retryId]);
      assert.deepEqual(dead.rows[0], { state: "dead", attempts: 6, last_error_code: "provider_unavailable" });
      const noProvider = await maintenance.processBillingInbox({ pool, provider: null, config: null });
      assert.deepEqual(noProvider, { claimed: 0, processed: 0, retried: 0, dead: 0 });
    });

    await t.test("B14 manual subscription reconciliation shares one database lock with the parent worker", async () => {
      const lockClient = await pool.connect();
      try {
        await lockClient.query("SELECT pg_advisory_lock($1, $2)", maintenance.BILLING_RECONCILIATION_LOCK_KEY);
        const skipped = await maintenance.reconcileStaleSubscriptions({ pool, provider: fakeProvider, config: checkoutConfig });
        assert.deepEqual(skipped, { checked: 0, failed: 0, skipped: true });
      } finally {
        await lockClient.query("SELECT pg_advisory_unlock($1, $2)", maintenance.BILLING_RECONCILIATION_LOCK_KEY).catch(() => undefined);
        lockClient.release();
      }
    });

    await t.test("owner coupon is server scoped and zero-price settlement remains required", async () => {
      const user = await createVerifiedUser("owner_coupon");
      const ownerTestDiscount = {userId:user.id, code:"OWNERZERO", discountId:"dsc_owner_zero"};
      process.env.PREMIUM_OWNER_TEST_DISCOUNT = JSON.stringify(ownerTestDiscount);
      billing.setBillingProviderForTests(fakeProvider);
      try {
        const checkout = await apiRequest("/api/billing/checkout", {body:{plan:"monthly"},cookie:user.cookie,idempotencyKey:randomUUID()});
        assert.equal(checkout.status,200);
        assert.equal(providerState.lastCheckoutBody.discount_code,"OWNERZERO");
        assert.equal(providerState.lastCheckoutBody.feature_flags.allow_discount_code,false);
        const attemptId=(await readJson(checkout)).data.attemptId;
        const customerId=(await pool.query("SELECT customer_id FROM billing_customers WHERE user_id=$1",[user.id])).rows[0].customer_id;
        const id="sub_owner_zero";
        const subscription={...makeSubscription({id,customerId,attemptId,userId:user.id}),recurring_pre_tax_amount:0,discount_id:"dsc_owner_zero"};
        providerState.subscriptions.set(id,subscription);
        const config={...checkoutConfig,ownerTestDiscount};
        const run=()=>billingEvents.reconcileBillingEvent({event:{event_type:"subscription.active",provider_event_at:new Date(scenarioIso("2026-10-15T00:00:00Z")),resource_type:"subscription",resource_id:id,subscription_id:id},provider:fakeProvider,config,pool,now:new Date(scenarioIso("2026-10-15T00:00:00Z"))});
        await assert.rejects(run,/subscription_payment_not_confirmed/);
        providerState.payments.set("pay_owner_zero",{...makePayment({id:"pay_owner_zero",subscriptionId:id}),total_amount:0});
        subscription.discount_id="dsc_wrong";
        await assert.rejects(run,/subscription_contract_mismatch/);
        subscription.discount_id="dsc_owner_zero";
        config.ownerTestDiscount={...ownerTestDiscount,userId:"another_account"};
        await assert.rejects(run,/subscription_contract_mismatch/);
        config.ownerTestDiscount=ownerTestDiscount;
        await run();
        assert.equal((await entitlements.getAccessSnapshot(pool,user.id,new Date(scenarioIso("2026-10-15T00:00:00Z")))).premiumActive,true);
      } finally {delete process.env.PREMIUM_OWNER_TEST_DISCOUNT;billing.setBillingProviderForTests(fakeProvider);}
    });

    await t.test("B13 status is private, account-scoped, and cannot grant access from a local flag", async () => {
      resetProviderCalls();
      const anonymous = await apiRequest("/api/billing/status", { method: "GET" });
      assert.equal(anonymous.status, 401);
      const own = await apiRequest("/api/billing/status", { method: "GET", cookie: testUsers.get("b03").cookie });
      assert.equal(own.status, 200);
      assert.match(own.headers.get("cache-control") ?? "", /private, no-store/);
      const body = await readJson(own);
      assert.equal(body.data.premiumActive, false);
      assert.equal(body.data.usage.total, 0);
      assert.equal(body.data.plan, null);
      assert.deepEqual(providerState.calls, {
        productRetrieve: 0, customerCreate: 0, checkoutCreate: 0, checkoutRetrieve: 0,
        customerRetrieve: 0, portalCreate: 0, subscriptionRetrieve: 0, paymentRetrieve: 0, paymentList: 0,
      },
        "status uses local rows and does not consult a provider");
      assert.equal(typeof body.data.accessFresh, "boolean");
    });
  } finally {
    billing.setBillingProviderForTests(undefined);
    if (runtime) await runtime.close().catch(() => undefined);
    await import("../../api/_lib/db.ts").then((db) => db.closeDatabasePool());
    await pool.end();
  }
});
