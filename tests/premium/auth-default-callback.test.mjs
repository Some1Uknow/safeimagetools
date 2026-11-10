import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import pg from "pg";
import { applyMigrations } from "../../scripts/migrations.mjs";
import { configurePremiumTestEnvironment, startPremiumServer } from "../support/premium-server.mjs";

test("default signup verification callback works once without allowing external redirects", async () => {
  const url = new URL(process.env.TEST_DATABASE_URL ?? "postgres://invalid.invalid/");
  if (!["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
      !/(?:^|[_-])test(?:$|[_-])/i.test(url.pathname.slice(1)) ||
      url.searchParams.get("application_name") !== "premium-test") {
    throw new Error("Set TEST_DATABASE_URL to a loopback test database with application_name=premium-test.");
  }
  const admin = new pg.Pool({ connectionString: url.href, max: 1 });
  const database = `auth_callback_test_${randomUUID().replaceAll("-", "")}`;
  let pool, runtime;
  try {
    await admin.query(`CREATE DATABASE "${database}"`);
    url.pathname = `/${database}`;
    process.env.TEST_DATABASE_URL = url.href;
    configurePremiumTestEnvironment({ origin: "http://127.0.0.1:4359" });
    pool = new pg.Pool({ connectionString: url.href, max: 1 });
    await applyMigrations(pool);
    runtime = await startPremiumServer({ port: 4359 });
    const { auth } = await import("../../api/_lib/auth.ts");
    assert.equal(auth.options.emailVerification.sendOnSignUp, true);
    const email = `default-${randomUUID()}@example.test`;
    const signup = await fetch(`${runtime.origin}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { Origin: runtime.origin, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Default Callback Test", email, password: randomUUID() }),
    });
    assert.equal(signup.status, 200);
    const signupBody = await signup.json();
    assert.equal(signupBody.user?.email, email);
    assert.equal((await pool.query('SELECT count(*)::int n FROM "user" WHERE email=$1', [email])).rows[0].n, 1);
    const message = runtime.emails().find(entry => entry.to === email && entry.kind === "verify");
    assert.ok(message, "signup must generate an actual verification email");
    assert.equal(new URL(message.url).searchParams.get("callbackURL"), "/");
    const verified = await fetch(message.url, { redirect: "manual" });
    assert.equal(verified.status, 302);
    assert.equal(new URL(verified.headers.get("location"), runtime.origin).pathname, "/");
    assert.equal((await pool.query('SELECT "emailVerified" FROM "user" WHERE email=$1', [email])).rows[0].emailVerified, true);
    assert.equal((await fetch(message.url, { redirect: "manual" })).status, 400, "verification token must remain single-use");
    const hostile = new URL(message.url);
    hostile.searchParams.set("callbackURL", "https://attacker.example");
    assert.equal((await fetch(hostile, { redirect: "manual" })).status, 400);
  } finally {
    await runtime?.close();
    const { closeDatabasePool } = await import("../../api/_lib/db.ts");
    await closeDatabasePool();
    await pool?.end();
    await admin.query(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`);
    await admin.end();
  }
});
