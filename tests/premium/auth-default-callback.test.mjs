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
  const cleanupErrors = [];
  const isExpectedTermination = (err) =>
    err?.code === "57P01" ||
    /terminating connection due to administrator command/i.test(err?.message ?? "");

  const handlePoolError = (err) => {
    if (!isExpectedTermination(err)) cleanupErrors.push(err);
  };

  const admin = new pg.Pool({ connectionString: url.href, max: 1 });
  admin.on("error", handlePoolError);
  const database = `auth_callback_test_${randomUUID().replaceAll("-", "")}`;
  if (!/^auth_callback_test_[a-f0-9]{32}$/.test(database)) {
    throw new Error("Invalid disposable test database name generated.");
  }
  let pool, runtime, databaseCreated = false, primaryError;
  try {
    await admin.query(`CREATE DATABASE "${database}"`);
    databaseCreated = true;
    url.pathname = `/${database}`;
    process.env.TEST_DATABASE_URL = url.href;
    configurePremiumTestEnvironment({ origin: "http://127.0.0.1:4359" });
    pool = new pg.Pool({ connectionString: url.href, max: 1 });
    pool.on("error", handlePoolError);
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
  } catch (err) {
    primaryError = err;
    throw err;
  } finally {
    try {
      await runtime?.close();
    } catch (err) {
      cleanupErrors.push(err);
    }
    try {
      const { closeDatabasePool } = await import("../../api/_lib/db.ts");
      await closeDatabasePool();
    } catch (err) {
      if (!isExpectedTermination(err)) cleanupErrors.push(err);
    }
    try {
      await pool?.end();
    } catch (err) {
      if (!isExpectedTermination(err)) cleanupErrors.push(err);
    }
    if (databaseCreated && /^auth_callback_test_[a-f0-9]{32}$/.test(database)) {
      try {
        for (let attempt = 0; attempt < 50; attempt += 1) {
          const remaining = await admin.query(
            "SELECT pid FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()",
            [database],
          );
          if (remaining.rowCount === 0) break;
          await admin.query(
            "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = $1 AND pid <> pg_backend_pid()",
            [database],
          );
          await new Promise((resolve) => setImmediate(resolve));
        }
        await admin.query(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`);
      } catch (err) {
        cleanupErrors.push(err);
      }
    }
    try {
      await admin.end();
    } catch (err) {
      cleanupErrors.push(err);
    }
    if (!primaryError && cleanupErrors.length > 0) {
      throw cleanupErrors.length === 1 ? cleanupErrors[0] : new AggregateError(cleanupErrors, "Teardown failed");
    }
  }
});
