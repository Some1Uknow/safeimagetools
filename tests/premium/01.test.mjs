import assert from "node:assert/strict";
import { createSign, generateKeyPairSync, randomUUID } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import pg from "pg";
import { applyMigrations, defaultMigrationsDirectory } from "../../scripts/migrations.mjs";
import {
  configurePremiumTestEnvironment,
  startPremiumServer,
} from "../support/premium-server.mjs";

configurePremiumTestEnvironment();

const baseURL = process.env.BETTER_AUTH_URL;
const credentials = {
  email: `premium-${randomUUID()}@example.test`,
  password: "First Passphrase Example 81",
  changedPassword: "Second Passphrase Example 92",
};
const { Pool } = pg;
let pool;
let runtime;
let resetLink;
let activeSessionCookie;
let emailUserId;

function requireDisposableTestDatabase() {
  const raw = process.env.TEST_DATABASE_URL;
  if (!raw) throw new Error("Set TEST_DATABASE_URL to a local, explicitly test-marked PostgreSQL database.");

  const url = new URL(raw);
  const databaseName = decodeURIComponent(url.pathname.replace(/^\//, ""));
  const applicationName = url.searchParams.get("application_name");
  if (!/(?:^|[_-])test(?:$|[_-])/i.test(databaseName) || applicationName !== "premium-test") {
    throw new Error("Refusing Premium integration tests: TEST_DATABASE_URL needs a test-named database and application_name=premium-test.");
  }
  if (!new Set(["127.0.0.1", "localhost", "::1"]).has(url.hostname)) {
    throw new Error("Premium integration tests require a loopback PostgreSQL host.");
  }
  for (const name of ["DATABASE_URL", "STAGING_DATABASE_URL", "PRODUCTION_DATABASE_URL", "VERCEL_DB_URL"]) {
    if (process.env[name] && process.env[name] === raw) {
      throw new Error(`Refusing Premium integration tests: TEST_DATABASE_URL matches ${name}.`);
    }
  }
  return raw;
}

const databaseUrl = requireDisposableTestDatabase();

async function authRequest(pathname, {
  method = "POST",
  body,
  cookie,
  origin = baseURL,
  redirect = "manual",
  headers: extraHeaders,
} = {}) {
  const headers = new Headers(extraHeaders);
  headers.set("Connection", "close");
  if (origin) headers.set("Origin", origin);
  if (cookie) headers.set("Cookie", cookie);
  if (body !== undefined) {
    headers.set("Content-Type", "application/json");
    body = JSON.stringify(body);
  }
  return fetch(new URL(pathname, baseURL), { method, headers, body, redirect });
}

function setCookies(response) {
  return typeof response.headers.getSetCookie === "function"
    ? response.headers.getSetCookie()
    : [];
}

function cookieHeader(response) {
  return setCookies(response)
    .map((value) => value.split(";", 1)[0])
    .filter(Boolean)
    .join("; ");
}

function mergeCookieHeaders(...values) {
  const cookies = new Map();
  for (const value of values.filter(Boolean)) {
    for (const pair of value.split(";")) {
      const trimmed = pair.trim();
      const separator = trimmed.indexOf("=");
      if (separator > 0) cookies.set(trimmed.slice(0, separator), trimmed.slice(separator + 1));
    }
  }
  return [...cookies].map(([name, value]) => `${name}=${value}`).join("; ");
}

async function responseJson(response) {
  return response.json().catch(() => null);
}

async function makeUser(email) {
  const response = await authRequest("/api/auth/sign-up/email", {
    body: { name: "Premium Test User", email, password: credentials.password, callbackURL: "/account" },
  });
  return { response, body: await responseJson(response) };
}

async function verifyEmailMessage(message) {
  assert.ok(message?.url, "captured verification email has a generated URL");
  const response = await fetch(message.url, { redirect: "manual" });
  return { response, location: response.headers.get("location") };
}

async function clearRateLimits() {
  await pool.query("DELETE FROM application_rate_limit");
  await pool.query('DELETE FROM "rateLimit"');
}

function getUser(email) {
  return pool.query('SELECT id, "emailVerified" FROM "user" WHERE email = $1', [email]);
}

function makeGoogleIdToken({ email, subject, nonce }) {
  const nowSeconds = Math.floor(Date.now() / 1_000);
  const header = Buffer.from(JSON.stringify({ alg: "RS256", kid: "premium-test-google-key", typ: "JWT" })).toString("base64url");
  const payload = Buffer.from(JSON.stringify({
    iss: "https://accounts.google.com",
    aud: "premium-test-google-client",
    sub: subject,
    email,
    email_verified: true,
    name: "Google Test User",
    iat: nowSeconds,
    exp: nowSeconds + 600,
    ...(nonce ? { nonce } : {}),
  })).toString("base64url");
  const unsigned = `${header}.${payload}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  return `${unsigned}.${signer.sign(googlePrivateKey).toString("base64url")}`;
}

const { privateKey: googlePrivateKey, publicKey: googlePublicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const googleJwk = {
  ...googlePublicKey.export({ format: "jwk" }),
  kid: "premium-test-google-key",
  alg: "RS256",
  use: "sig",
};

async function beginGoogleFlow(pathname, { cookie, ...body }) {
  const response = await authRequest(pathname, { body, cookie });
  const result = await responseJson(response);
  assert.equal(response.status, 200, JSON.stringify(result));
  assert.equal(typeof result?.url, "string");
  const authorizationURL = new URL(result.url);
  assert.equal(authorizationURL.hostname, "accounts.google.com");
  return {
    response,
    authorizationURL,
    cookie: mergeCookieHeaders(cookie, cookieHeader(response)),
  };
}

async function finishGoogleFlow(flow, { email, subject }) {
  const idToken = makeGoogleIdToken({
    email,
    subject,
    nonce: flow.authorizationURL.searchParams.get("nonce") ?? undefined,
  });
  const originalFetch = globalThis.fetch;
  const providerRequests = [];
  globalThis.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
    providerRequests.push(url.origin + url.pathname);
    if (url.hostname === "127.0.0.1" || url.hostname === "localhost") return originalFetch(input, init);
    if (url.href === "https://oauth2.googleapis.com/token") {
      return new Response(JSON.stringify({
        access_token: "premium-test-google-access-token",
        expires_in: 3_600,
        id_token: idToken,
        refresh_token: "premium-test-google-refresh-token",
        scope: "openid email profile",
        token_type: "Bearer",
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (url.href === "https://www.googleapis.com/oauth2/v3/certs") {
      return new Response(JSON.stringify({ keys: [googleJwk] }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (url.href.startsWith("https://www.googleapis.com/oauth2/v3/certs?")) {
      return new Response(JSON.stringify({ keys: [googleJwk] }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    return new Response("Unexpected outbound provider request", { status: 502 });
  };

  try {
    const callbackURL = new URL("/api/auth/callback/google", baseURL);
    callbackURL.searchParams.set("code", "premium-test-auth-code");
    callbackURL.searchParams.set("state", flow.authorizationURL.searchParams.get("state") ?? "");
    const response = await authRequest(`${callbackURL.pathname}${callbackURL.search}`, {
      method: "GET",
      cookie: flow.cookie,
      origin: null,
    });
    return { response, location: response.headers.get("location"), cookies: setCookies(response), providerRequests };
  } finally {
    globalThis.fetch = originalFetch;
  }
}

test("Premium specification 01 integration gate", async (t) => {
  pool = new Pool({ connectionString: databaseUrl, max: 1, connectionTimeoutMillis: 3_000, statement_timeout: 5_000 });
  const existing = await pool.query(`
    SELECT to_regclass('public."user"') AS users,
           to_regclass('public.premium_schema_migrations') AS ledger
  `);
  assert.equal(existing.rows[0].users, null, "the test database must be empty before migration checks");
  assert.equal(existing.rows[0].ledger, null, "the test migration ledger must not exist yet");

  try {
    await t.test("A01 applies migrations once, remains idempotent, and rejects checksum edits", async () => {
      const first = await applyMigrations(pool);
      assert.deepEqual(first.map(({ name, status }) => [name, status]), [
        ["001-auth.sql", "applied"],
        ["002-billing.sql", "applied"],
        ["003-billing-checkout-verification.sql", "applied"],
        ["004-images.sql", "applied"],
        ["005-image-retention-guards.sql", "applied"],
        ["006-browser-premium-previews.sql", "applied"],
        ["007-cancelled-subscription-history.sql", "applied"],
        ["008-credit-ledger.sql", "applied"],
        ["009-batch-credit-wallet.sql", "applied"],
        ["010-pricing-compatibility.sql", "applied"],
        ["011-batch-credit-tasks.sql", "applied"],
        ["012-sponsorship.sql", "applied"],
        ["013-sponsor-payment-routing.sql", "applied"],
        ["014-sponsor-http-traffic.sql", "applied"],
        ["015-sponsor-listing-details.sql", "applied"],
      ]);
      const snapshot = await pool.query(`
        SELECT count(*)::int AS count
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name IN ('user','session','account','verification','ssoProvider','rateLimit','application_rate_limit','auth_verification_token','premium_schema_migrations')
      `);
      assert.equal(snapshot.rows[0].count, 9);

      const second = await applyMigrations(pool);
      assert.deepEqual(second.map(({ name, status }) => [name, status]), [
        ["001-auth.sql", "unchanged"],
        ["002-billing.sql", "unchanged"],
        ["003-billing-checkout-verification.sql", "unchanged"],
        ["004-images.sql", "unchanged"],
        ["005-image-retention-guards.sql", "unchanged"],
        ["006-browser-premium-previews.sql", "unchanged"],
        ["007-cancelled-subscription-history.sql", "unchanged"],
        ["008-credit-ledger.sql", "unchanged"],
        ["009-batch-credit-wallet.sql", "unchanged"],
        ["010-pricing-compatibility.sql", "unchanged"],
        ["011-batch-credit-tasks.sql", "unchanged"],
        ["012-sponsorship.sql", "unchanged"],
        ["013-sponsor-payment-routing.sql", "unchanged"],
        ["014-sponsor-http-traffic.sql", "unchanged"],
        ["015-sponsor-listing-details.sql", "unchanged"],
      ]);
      const afterSecond = await pool.query(`
        SELECT count(*)::int AS count
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_name IN ('user','session','account','verification','ssoProvider','rateLimit','application_rate_limit','auth_verification_token','premium_schema_migrations')
      `);
      assert.equal(afterSecond.rows[0].count, snapshot.rows[0].count);

      const temporaryDirectory = await mkdtemp(path.join(tmpdir(), "premium-migration-tamper-"));
      try {
        const migration = await readFile(path.join(defaultMigrationsDirectory, "001-auth.sql"), "utf8");
        await writeFile(path.join(temporaryDirectory, "001-auth.sql"), `${migration}\n-- tampered checksum\n`);
        await assert.rejects(() => applyMigrations(pool, temporaryDirectory), /Migration checksum mismatch: 001-auth\.sql/);
      } finally {
        await rm(temporaryDirectory, { recursive: true, force: true });
      }

      runtime = await startPremiumServer();
    });

    await t.test("Google-only mode hides email capability and denies all disabled email routes before work", async (disabledTest) => {
      const authEnv = {
        nodeEnv: process.env.NODE_ENV,
        premiumTestMode: process.env.PREMIUM_TEST_MODE,
        emailEnabled: process.env.AUTH_EMAIL_PASSWORD_ENABLED,
      };
      disabledTest.after(() => {
        process.env.NODE_ENV = authEnv.nodeEnv;
        process.env.PREMIUM_TEST_MODE = authEnv.premiumTestMode;
        process.env.AUTH_EMAIL_PASSWORD_ENABLED = authEnv.emailEnabled;
      });
      process.env.NODE_ENV = "production";
      delete process.env.PREMIUM_TEST_MODE;
      assert.equal((await import("../../api/_lib/email.ts")).isEmailPasswordEnabled(), false,
        "a configured flag without a real production sender stays closed");
      process.env.NODE_ENV = authEnv.nodeEnv;
      process.env.PREMIUM_TEST_MODE = authEnv.premiumTestMode;

      process.env.AUTH_EMAIL_PASSWORD_ENABLED = "false";
      const capabilityResponse = await authRequest("/api/auth/capabilities", { method: "GET" });
      assert.equal(capabilityResponse.status, 200);
      assert.deepEqual(await responseJson(capabilityResponse), { google: true, emailPassword: false });
      assert.equal(capabilityResponse.headers.get("cache-control"), "private, no-store");

      const beforeUsers = Number((await pool.query('SELECT count(*)::int AS count FROM "user"')).rows[0].count);
      const beforeEmails = runtime.emails().length;
      const beforeLimits = Number((await pool.query("SELECT count(*)::int AS count FROM application_rate_limit")).rows[0].count);
      const disabledRequests = [
        ["/api/auth/sign-up/email", "POST", { name: "Disabled", email: credentials.email, password: credentials.password }],
        ["/api/auth/sign-in/email", "POST", { email: credentials.email, password: credentials.password }],
        ["/api/auth/send-verification-email", "POST", { email: credentials.email }],
        ["/api/auth/request-password-reset", "POST", { email: credentials.email }],
        ["/api/auth/reset-password", "POST", { token: "disabled-token", newPassword: credentials.changedPassword }],
        ["/api/auth/reset-password/disabled-token?callbackURL=%2Faccount", "GET"],
        ["/api/auth/change-password", "POST", { currentPassword: credentials.password, newPassword: credentials.changedPassword }],
        ["/api/auth/change-email", "POST", { newEmail: `disabled-${randomUUID()}@example.test` }],
        ["/api/auth/verify-email?token=disabled-token&callbackURL=%2Faccount", "GET"],
        ["/api/account/set-password", "POST", { newPassword: credentials.changedPassword }],
      ];
      for (const [pathname, method, body] of disabledRequests) {
        const response = await authRequest(pathname, { method, body });
        assert.equal(response.status, 403, `${method} ${pathname} was not denied`);
        const result = await responseJson(response);
        assert.ok(
          ["EMAIL_PASSWORD_DISABLED", "email_password_disabled"].includes(result?.code ?? result?.error?.code),
          `${method} ${pathname} returned no disabled-feature code`,
        );
      }
      assert.equal(Number((await pool.query('SELECT count(*)::int AS count FROM "user"')).rows[0].count), beforeUsers);
      assert.equal(runtime.emails().length, beforeEmails);
      assert.equal(Number((await pool.query("SELECT count(*)::int AS count FROM application_rate_limit")).rows[0].count), beforeLimits);

      const google = await authRequest("/api/auth/sign-in/social", {
        body: { provider: "google", callbackURL: "/account" },
      });
      assert.equal(google.status, 200, await google.clone().text());
      assert.match((await responseJson(google))?.url ?? "", /^https:\/\/accounts\.google\.com\//);
      process.env.AUTH_EMAIL_PASSWORD_ENABLED = authEnv.emailEnabled;
    });

    await t.test("A02 requires verification before email/password sign-in and does not contact another provider", async () => {
      await clearRateLimits();
      const originalFetch = globalThis.fetch;
      const unexpectedProviderRequests = [];
      globalThis.fetch = async (input, init) => {
        const url = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
        if (
          url.hostname !== "127.0.0.1" &&
          url.hostname !== "localhost" &&
          url.origin !== "https://mail.test.invalid"
        ) {
          unexpectedProviderRequests.push(url.origin);
        }
        return originalFetch(input, init);
      };
      let signedUp;
      try {
        signedUp = await makeUser(credentials.email);
      } finally {
        globalThis.fetch = originalFetch;
      }

      assert.ok(signedUp.response.status < 400, JSON.stringify(signedUp.body));
      assert.equal(signedUp.body?.user?.emailVerified, false);
      emailUserId = signedUp.body.user.id;
      const rows = await getUser(credentials.email);
      assert.equal(rows.rowCount, 1);
      assert.equal(rows.rows[0].id, emailUserId);
      assert.equal(rows.rows[0].emailVerified, false);

      const captured = runtime.emails().filter((message) => message.to === credentials.email);
      assert.equal(captured.length, 1);
      assert.equal(captured[0].kind, "verify");
      assert.equal(unexpectedProviderRequests.length, 0, "signup must not make billing/provider requests");
      const accounts = await pool.query('SELECT "providerId" FROM "account" WHERE "userId" = $1', [emailUserId]);
      assert.deepEqual(accounts.rows.map(({ providerId }) => providerId), ["credential"]);

      const denied = await authRequest("/api/auth/sign-in/email", {
        body: { email: credentials.email, password: credentials.password, callbackURL: "/account" },
      });
      const deniedBody = await responseJson(denied);
      assert.equal(denied.status, 403);
      assert.equal(deniedBody?.code, "EMAIL_NOT_VERIFIED");
      assert.equal((await pool.query('SELECT count(*)::int AS count FROM "user" WHERE email = $1', [credentials.email])).rows[0].count, 1);
    });

    await t.test("A03 verifies once, rejects replay, and expires the native link under the injected test clock", async (a03) => {
      const message = runtime.emails().find((entry) => entry.to === credentials.email && entry.kind === "verify");
      const verified = await verifyEmailMessage(message);
      assert.ok([200, 302].includes(verified.response.status));
      assert.equal((await getUser(credentials.email)).rows[0].emailVerified, true);
      const replay = await verifyEmailMessage(message);
      assert.ok(replay.response.status >= 400, `verification replay returned ${replay.response.status}`);
      assert.equal((await getUser(credentials.email)).rows[0].emailVerified, true);

      await a03.test("an expired verification JWT is denied without changing the account", async (expiredTest) => {
        await clearRateLimits();
        const expiredEmail = `expired-${randomUUID()}@example.test`;
        const now = Date.now();
        expiredTest.mock.timers.enable({ apis: ["Date"], now });
        const signup = await makeUser(expiredEmail);
        assert.ok(signup.response.status < 400, JSON.stringify(signup.body));
        const expiredMessage = runtime.emails().find((entry) => entry.to === expiredEmail && entry.kind === "verify");
        assert.ok(expiredMessage);
        expiredTest.mock.timers.setTime(now + 2 * 60 * 60 * 1_000);
        const result = await verifyEmailMessage(expiredMessage);
        assert.ok(result.response.status >= 400 || (result.location && new URL(result.location, baseURL).searchParams.has("error")));
        const expiredUser = await getUser(expiredEmail);
        assert.equal(expiredUser.rows[0].emailVerified, false);
      });
    });

    await t.test("A04 returns the same reset response for known and unknown addresses", async () => {
      await clearRateLimits();
      runtime.clearEmails();
      const known = await authRequest("/api/auth/request-password-reset", {
        body: { email: credentials.email, redirectTo: "/reset-password" },
      });
      const knownBody = await responseJson(known);
      const unknown = await authRequest("/api/auth/request-password-reset", {
        body: { email: `missing-${randomUUID()}@example.test`, redirectTo: "/reset-password" },
      });
      const unknownBody = await responseJson(unknown);
      assert.equal(known.status, unknown.status);
      assert.deepEqual(knownBody, unknownBody);
      assert.equal(knownBody?.status, true);
      assert.equal(runtime.emails().length, 1);
      assert.equal(runtime.emails()[0].to, credentials.email);
      assert.equal(runtime.emails()[0].kind, "reset");
      resetLink = runtime.emails()[0].url;
    });

    await t.test("A05 resets the password once, revokes the old session, and makes the new password usable", async () => {
      const beforeResetLogin = await authRequest("/api/auth/sign-in/email", {
        body: { email: credentials.email, password: credentials.password, callbackURL: "/account" },
      });
      assert.equal(beforeResetLogin.status, 200, await beforeResetLogin.clone().text());
      const priorSession = cookieHeader(beforeResetLogin);
      assert.ok(priorSession.includes("better-auth.session_token="));
      const sessionBefore = await authRequest("/api/auth/get-session", { method: "GET", cookie: priorSession, origin: null });
      assert.equal((await responseJson(sessionBefore))?.user?.id, emailUserId);

      const validLink = await fetch(resetLink, { redirect: "manual" });
      assert.equal(validLink.status, 302);
      const resetLocation = new URL(validLink.headers.get("location"));
      assert.equal(resetLocation.pathname, "/reset-password");
      const token = resetLocation.searchParams.get("token");
      assert.ok(token);
      const reset = await authRequest("/api/auth/reset-password", {
        body: { newPassword: credentials.changedPassword, token },
      });
      assert.equal(reset.status, 200, await reset.clone().text());

      const revoked = await authRequest("/api/auth/get-session", { method: "GET", cookie: priorSession, origin: null });
      assert.equal((await responseJson(revoked))?.user ?? null, null);
      const oldLogin = await authRequest("/api/auth/sign-in/email", {
        body: { email: credentials.email, password: credentials.password, callbackURL: "/account" },
      });
      assert.ok(oldLogin.status >= 400);
      const newLogin = await authRequest("/api/auth/sign-in/email", {
        body: { email: credentials.email, password: credentials.changedPassword, callbackURL: "/account" },
      });
      assert.equal(newLogin.status, 200, await newLogin.clone().text());
      activeSessionCookie = cookieHeader(newLogin);
      const activeCheck = await authRequest("/api/auth/get-session", { method: "GET", cookie: activeSessionCookie, origin: null });
      assert.equal((await responseJson(activeCheck))?.user?.id, emailUserId);
      const replay = await authRequest("/api/auth/reset-password", {
        body: { newPassword: "Third Passphrase Example 103", token },
      });
      assert.ok(replay.status >= 400);
    });

    await t.test("A06 rejects forged sessions, hostile Origins, and external return URLs", async () => {
      await clearRateLimits();
      const forged = await authRequest("/api/auth/list-accounts", {
        method: "GET",
        cookie: "better-auth.session_token=forged.session.value",
        origin: null,
      });
      assert.ok(forged.status >= 400);

      const missingOrigin = await authRequest("/api/auth/sign-in/email", {
        body: { email: credentials.email, password: credentials.changedPassword, callbackURL: "/account" },
        origin: null,
      });
      assert.equal(missingOrigin.status, 403);
      const forgedOrigin = await authRequest("/api/auth/change-email", {
        body: { newEmail: `stolen-${randomUUID()}@example.test`, callbackURL: "/account" },
        cookie: activeSessionCookie,
        origin: "https://attacker.example",
      });
      assert.equal(forgedOrigin.status, 403);

      for (const callbackURL of ["https://attacker.example", "//attacker.example", "/%2f%2fattacker.example", "/\\attacker.example"]) {
        const hostile = await authRequest("/api/auth/sign-in/social", {
          body: { provider: "google", callbackURL, errorCallbackURL: "/sign-in" },
        });
        assert.ok(hostile.status >= 400, `${callbackURL} was accepted`);
        assert.ok(!String(hostile.headers.get("location") ?? "").includes("attacker.example"));

        const hostileEmailChange = await authRequest("/api/auth/change-email", {
          body: { newEmail: `hostile-${randomUUID()}@example.test`, callbackURL },
          cookie: activeSessionCookie,
        });
        assert.ok(hostileEmailChange.status >= 400, `email change accepted ${callbackURL}`);
        assert.equal((await getUser(credentials.email)).rows[0].id, emailUserId);
      }

      const noStore = await authRequest("/api/auth/get-session", { method: "GET", origin: null });
      assert.match(noStore.headers.get("cache-control") ?? "", /private, no-store/);
    });

    await t.test("A07 keeps a database-backed session across a runtime restart, then revokes it on sign-out", async () => {
      const liveSession = await authRequest("/api/auth/get-session", { method: "GET", cookie: activeSessionCookie, origin: null });
      assert.equal((await responseJson(liveSession))?.user?.id, emailUserId);
      await runtime.close();
      runtime = await startPremiumServer();

      const afterRestart = await authRequest("/api/auth/get-session", { method: "GET", cookie: activeSessionCookie, origin: null });
      assert.equal((await responseJson(afterRestart))?.user?.id, emailUserId);
      const signedOut = await authRequest("/api/auth/sign-out", { cookie: activeSessionCookie });
      assert.equal(signedOut.status, 200);
      assert.ok(setCookies(signedOut).length >= 2, "native sign-out should preserve separate cookie expirations");
      const afterSignOut = await authRequest("/api/auth/get-session", { method: "GET", cookie: activeSessionCookie, origin: null });
      assert.equal((await responseJson(afterSignOut))?.user ?? null, null);
    });

    await t.test("A08 links Google to email-first and Google-first accounts without merges", async () => {
      await clearRateLimits();
      const emailFirstLogin = await authRequest("/api/auth/sign-in/email", {
        body: { email: credentials.email, password: credentials.changedPassword, callbackURL: "/account" },
      });
      assert.equal(emailFirstLogin.status, 200, await emailFirstLogin.clone().text());
      activeSessionCookie = cookieHeader(emailFirstLogin);
      const accountBefore = await pool.query('SELECT count(*)::int AS count FROM "account" WHERE "userId" = $1', [emailUserId]);
      assert.equal(accountBefore.rows[0].count, 1);
      const emailFirstFlow = await beginGoogleFlow("/api/auth/link-social", {
        provider: "google",
        callbackURL: "/account",
        errorCallbackURL: "/account",
        cookie: activeSessionCookie,
      });
      const linked = await finishGoogleFlow(emailFirstFlow, { email: credentials.email, subject: "google-email-first" });
      assert.equal(linked.response.status, 302, JSON.stringify({ status: linked.response.status, location: linked.location, providerRequests: linked.providerRequests }));
      assert.equal(new URL(linked.location, baseURL).pathname, "/account");
      const linkedAccount = await pool.query('SELECT "userId" FROM "account" WHERE "providerId" = $1 AND "accountId" = $2', ["google", "google-email-first"]);
      assert.equal(linkedAccount.rows[0]?.userId, emailUserId);

      const bobEmail = `conflict-${randomUUID()}@example.test`;
      await clearRateLimits();
      const bobSignup = await makeUser(bobEmail);
      assert.ok(bobSignup.response.status < 400, JSON.stringify(bobSignup.body));
      const bobVerification = runtime.emails().find((entry) => entry.to === bobEmail && entry.kind === "verify");
      await verifyEmailMessage(bobVerification);
      const bobLogin = await authRequest("/api/auth/sign-in/email", {
        body: { email: bobEmail, password: credentials.password, callbackURL: "/account" },
      });
      assert.equal(bobLogin.status, 200);
      const bobCookie = cookieHeader(bobLogin);
      const conflictFlow = await beginGoogleFlow("/api/auth/link-social", {
        provider: "google",
        callbackURL: "/account",
        errorCallbackURL: "/account",
        cookie: bobCookie,
      });
      const conflict = await finishGoogleFlow(conflictFlow, { email: credentials.email, subject: "google-email-first" });
      assert.equal(conflict.response.status, 302);
      assert.match(new URL(conflict.location, baseURL).searchParams.get("error") ?? "", /account|link|identity|email/i);
      const identities = await pool.query('SELECT "userId" FROM "account" WHERE "providerId" = $1 AND "accountId" = $2', ["google", "google-email-first"]);
      assert.deepEqual(identities.rows.map(({ userId }) => userId), [emailUserId]);

      const googleFirstFlow = await beginGoogleFlow("/api/auth/sign-in/social", {
        provider: "google",
        callbackURL: "/account",
        errorCallbackURL: "/account",
      });
      const googleFirst = await finishGoogleFlow(googleFirstFlow, {
        email: `google-first-${randomUUID()}@example.test`,
        subject: "google-first-subject",
      });
      assert.equal(googleFirst.response.status, 302);
      const googleFirstLocation = new URL(googleFirst.location, baseURL);
      assert.equal(googleFirstLocation.pathname, "/account");
      const googleFirstCookie = cookieHeader(googleFirst.response);
      const googleFirstSession = await authRequest("/api/auth/get-session", {
        method: "GET",
        cookie: googleFirstCookie,
        origin: null,
      });
      const googleFirstUserId = (await responseJson(googleFirstSession))?.user?.id;
      assert.ok(googleFirstUserId);
      const setPassword = await authRequest("/api/account/set-password", {
        body: { newPassword: "Google First Passphrase 82" },
        cookie: googleFirstCookie,
      });
      assert.equal(setPassword.status, 200, await setPassword.clone().text());
      const googleFirstUser = await pool.query('SELECT email FROM "user" WHERE id = $1', [googleFirstUserId]);
      const emailLogin = await authRequest("/api/auth/sign-in/email", {
        body: { email: googleFirstUser.rows[0].email, password: "Google First Passphrase 82", callbackURL: "/account" },
      });
      assert.equal(emailLogin.status, 200);
      const providers = await pool.query('SELECT "providerId" FROM "account" WHERE "userId" = $1 ORDER BY "providerId"', [googleFirstUserId]);
      assert.deepEqual(providers.rows.map(({ providerId }) => providerId), ["credential", "google"]);
      assert.equal((await getUser(googleFirstUser.rows[0].email)).rows[0].id, googleFirstUserId);

      assert.ok(emailFirstFlow.authorizationURL.searchParams.has("state"));
      assert.ok(googleFirstFlow.authorizationURL.searchParams.has("state"));
      assert.ok(linked.providerRequests.includes("https://oauth2.googleapis.com/token"));
    });

    await t.test("email changes require a session and update the address only after native verification", async () => {
      await clearRateLimits();
      runtime.clearEmails();
      const oldEmail = `email-change-${randomUUID()}@example.test`;
      const newEmail = `changed-${randomUUID()}@example.test`;
      const signup = await makeUser(oldEmail);
      assert.ok(signup.response.status < 400, JSON.stringify(signup.body));
      const initialVerification = runtime.emails().find((message) => message.to === oldEmail && message.kind === "verify");
      assert.ok(initialVerification);
      const verified = await verifyEmailMessage(initialVerification);
      assert.ok([200, 302].includes(verified.response.status));

      const login = await authRequest("/api/auth/sign-in/email", {
        body: { email: oldEmail, password: credentials.password, callbackURL: "/account" },
      });
      assert.equal(login.status, 200, await login.clone().text());
      const sessionCookie = cookieHeader(login);
      const unauthenticated = await authRequest("/api/auth/change-email", {
        body: { newEmail, callbackURL: "/account" },
      });
      assert.ok(unauthenticated.status >= 400, "email changes require an authenticated current session");

      const request = await authRequest("/api/auth/change-email", {
        body: { newEmail, callbackURL: "/account" },
        cookie: sessionCookie,
      });
      assert.equal(request.status, 200, await request.clone().text());
      const beforeVerification = await pool.query('SELECT id, email, "emailVerified" FROM "user" WHERE email = $1', [oldEmail]);
      assert.equal(beforeVerification.rowCount, 1);
      assert.equal(beforeVerification.rows[0].email, oldEmail);
      assert.equal(beforeVerification.rows[0].emailVerified, true);
      assert.equal((await pool.query('SELECT count(*)::int AS count FROM "user" WHERE email = $1', [newEmail])).rows[0].count, 0);

      const changeVerification = runtime.emails().find((message) => message.to === newEmail);
      assert.ok(changeVerification, "Better Auth sends the generated verification link to the new address");
      const applied = await verifyEmailMessage(changeVerification);
      assert.ok([200, 302].includes(applied.response.status));
      const afterVerification = await pool.query('SELECT id, email, "emailVerified" FROM "user" WHERE email = $1', [newEmail]);
      assert.equal(afterVerification.rowCount, 1);
      assert.equal(afterVerification.rows[0].id, beforeVerification.rows[0].id, "email changes preserve the stable user ID");
      assert.equal(afterVerification.rows[0].emailVerified, true);
      assert.equal((await pool.query('SELECT count(*)::int AS count FROM "user" WHERE email = $1', [oldEmail])).rows[0].count, 0);

      const replay = await verifyEmailMessage(changeVerification);
      assert.ok(replay.response.status >= 400, "the email-change verification link cannot be replayed");
      assert.equal((await pool.query('SELECT email FROM "user" WHERE id = $1', [beforeVerification.rows[0].id])).rows[0].email, newEmail);
    });

    await t.test("A09 enforces atomic address, trusted-IP, and global email quotas", async () => {
      await clearRateLimits();
      runtime.clearEmails();
      assert.equal((await getUser(credentials.email)).rows[0].emailVerified, true);
      const addressAttempts = [];
      for (let index = 0; index < 3; index += 1) {
        addressAttempts.push(await authRequest("/api/auth/request-password-reset", {
          body: { email: credentials.email, redirectTo: "/reset-password" },
        }));
      }
      assert.deepEqual(addressAttempts.map((response) => response.status), [200, 200, 200]);
      const addressBlocked = await authRequest("/api/auth/request-password-reset", {
        body: { email: credentials.email, redirectTo: "/reset-password" },
      });
      assert.equal(addressBlocked.status, 429);
      const addressEmails = runtime.emails().filter((message) => message.to === credentials.email);
      assert.equal(addressEmails.length, 3);

      await clearRateLimits();
      const { enforceAuthAttemptLimits, reserveGlobalAuthMail } = await import("../../api/_lib/rate-limits.ts");
      const ipAttempts = await Promise.all(Array.from({ length: 12 }, (_, index) => enforceAuthAttemptLimits({
        path: "/request-password-reset",
        email: `unknown-${index}-${randomUUID()}@example.test`,
        ip: "198.51.100.42",
      })));
      assert.equal(ipAttempts.filter(({ allowed }) => allowed).length, 10);
      assert.equal(ipAttempts.filter(({ allowed }) => !allowed).length, 2);

      await clearRateLimits();
      const daily = await Promise.all(Array.from({ length: 120 }, () => reserveGlobalAuthMail()));
      assert.equal(daily.filter(Boolean).length, 100);
      assert.equal(await reserveGlobalAuthMail(), false);
    });
  } finally {
    if (runtime) await runtime.close().catch(() => undefined);
    const database = await import("../../api/_lib/db.ts");
    await database.closeDatabasePool();
    await pool.end();
  }
});
