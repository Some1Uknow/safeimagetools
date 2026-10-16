import assert from "node:assert/strict";
import { mkdir, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { randomUUID } from "node:crypto";
import { chromium, webkit } from "@playwright/test";
import pg from "pg";
import {
  configurePremiumTestEnvironment,
  startPremiumServer,
} from "../support/premium-server.mjs";

configurePremiumTestEnvironment();

function requireDisposableTestDatabase() {
  const raw = process.env.TEST_DATABASE_URL;
  if (!raw) throw new Error("Set TEST_DATABASE_URL to a local, explicitly test-marked PostgreSQL database.");
  const url = new URL(raw);
  const name = decodeURIComponent(url.pathname.replace(/^\//, ""));
  if (!/(?:^|[_-])test(?:$|[_-])/i.test(name) || url.searchParams.get("application_name") !== "premium-test") {
    throw new Error("Refusing Premium browser tests: use a test-named database with application_name=premium-test.");
  }
  if (!new Set(["127.0.0.1", "localhost", "::1"]).has(url.hostname)) {
    throw new Error("Premium browser tests require a loopback PostgreSQL host.");
  }
  for (const variable of ["DATABASE_URL", "STAGING_DATABASE_URL", "PRODUCTION_DATABASE_URL", "VERCEL_DB_URL"]) {
    if (process.env[variable] && process.env[variable] === raw) {
      throw new Error(`Refusing Premium browser tests: TEST_DATABASE_URL matches ${variable}.`);
    }
  }
  return raw;
}

const databaseUrl = requireDisposableTestDatabase();
const baseURL = process.env.BETTER_AUTH_URL;
const evidenceDirectory = resolve("specs/premium/evidence");
const screenshots = {
  desktop: resolve(evidenceDirectory, "01-a12-chromium.png"),
  mobile: resolve(evidenceDirectory, "01-a12-webkit-320.png"),
  googleOnly: resolve(evidenceDirectory, "01-google-only-chromium.png"),
};
const { Pool } = pg;
const pool = new Pool({ connectionString: databaseUrl, max: 1, connectionTimeoutMillis: 3_000, statement_timeout: 5_000 });
let runtime;
let chromiumBrowser;
let webkitBrowser;

async function clearTestLimits() {
  await pool.query("DELETE FROM application_rate_limit");
  await pool.query('DELETE FROM "rateLimit"');
}

async function run() {
  await stat(resolve("dist/index.html")).catch(() => {
    throw new Error("Build the static site before running Premium browser checks.");
  });
  await mkdir(evidenceDirectory, { recursive: true });
  await clearTestLimits();
  runtime = await startPremiumServer({ port: Number(new URL(baseURL).port), root: resolve("dist") });

  chromiumBrowser = await chromium.launch({ headless: true });
  const desktop = await chromiumBrowser.newPage({ viewport: { width: 1280, height: 900 } });
  await desktop.goto(`${baseURL}/sign-up`, { waitUntil: "networkidle" });
  await assert.equal(await desktop.getByRole("heading", { name: "Create your account" }).count(), 1);
  const name = desktop.getByLabel("Name");
  const email = desktop.getByLabel("Email address");
  const password = desktop.getByLabel("Password");
  await assert.equal(await name.getAttribute("autocomplete"), "name");
  await assert.equal(await email.getAttribute("autocomplete"), "email");
  await assert.equal(await password.getAttribute("autocomplete"), "new-password");
  await name.focus();
  await desktop.keyboard.press("Tab");
  await assert.equal(await desktop.evaluate(() => document.activeElement?.id), "email");
  await desktop.keyboard.press("Tab");
  await assert.equal(await desktop.evaluate(() => document.activeElement?.id), "password");

  await name.fill("Premium Browser Test");
  await email.fill("premium@example.test");
  await password.fill("Browser Test Passphrase 9301");
  await desktop.screenshot({ path: screenshots.desktop, fullPage: true });

  await password.fill("short");
  await desktop.getByRole("button", { name: "Create account" }).click();
  await assert.equal(await password.evaluate((input) => input.validity.tooShort), true);
  await assert.equal(await desktop.getByRole("heading", { name: "Create your account" }).count(), 1);

  await desktop.goto(`${baseURL}/sign-in`, { waitUntil: "networkidle" });
  await desktop.getByLabel("Email address").fill(`unknown-${randomUUID()}@example.test`);
  await desktop.getByLabel("Password").fill("Wrong Password 9301");
  await desktop.getByRole("button", { name: "Sign in" }).click();
  await desktop.getByRole("alert").waitFor({ state: "visible", timeout: 5_000 });
  assert.match(await desktop.getByRole("alert").innerText(), /could not|invalid|try again/i);

  webkitBrowser = await webkit.launch({ headless: true });
  const mobileContext = await webkitBrowser.newContext({
    viewport: { width: 320, height: 640 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 2,
  });
  const mobile = await mobileContext.newPage();
  await mobile.goto(`${baseURL}/sign-up`, { waitUntil: "networkidle" });
  const mobileName = mobile.getByLabel("Name");
  const mobileEmail = mobile.getByLabel("Email address");
  const mobilePassword = mobile.getByLabel("Password");
  await mobileName.fill("Mobile Test");
  await mobileEmail.focus();
  await mobileEmail.fill("mobile@example.test");
  await mobilePassword.focus();
  await mobilePassword.fill("Mobile Test Passphrase 9301");
  assert.equal(await mobileName.getAttribute("autocomplete"), "name");
  assert.equal(await mobileEmail.getAttribute("autocomplete"), "email");
  assert.equal(await mobilePassword.getAttribute("autocomplete"), "new-password");
  const dimensions = await mobile.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
  }));
  assert.ok(dimensions.document <= 320 && dimensions.body <= 320, JSON.stringify(dimensions));
  await mobile.screenshot({ path: screenshots.mobile, fullPage: true });

  const googleOnly = await chromiumBrowser.newPage({ viewport: { width: 1280, height: 900 } });
  await googleOnly.route("**/api/auth/capabilities", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    headers: { "Cache-Control": "private, no-store" },
    body: JSON.stringify({ google: true, emailPassword: false }),
  }));
  for (const path of ["/sign-up", "/forgot-password", "/reset-password"]) {
    await googleOnly.goto(`${baseURL}${path}`, { waitUntil: "networkidle" });
    await googleOnly.getByRole("button", { name: "Continue with Google" }).waitFor();
    const googleLogo = googleOnly.getByRole("button", { name: "Continue with Google" }).locator('img[src="/brand/google.svg"]');
    await googleLogo.evaluate(image => image.decode());
    assert.equal(await googleLogo.getAttribute("alt"), "", "Decorative logo preserves the accessible button name");
    assert.equal(await googleOnly.locator('input[type="email"], input[type="password"]').count(), 0, `${path} must not reveal email/password inputs`);
    assert.equal(await googleOnly.getByRole("link", { name: /forgot password|create an account/i }).count(), 0, `${path} must not link to disabled email flows`);
  }
  await googleOnly.goto(`${baseURL}/sign-in`, { waitUntil: "networkidle" });
  await googleOnly.getByRole("button", { name: "Continue with Google" }).waitFor();
  assert.equal(await googleOnly.locator('input[type="email"], input[type="password"]').count(), 0);
  assert.equal(await googleOnly.getByRole("link", { name: "Create an account" }).count(), 0);
  await googleOnly.screenshot({ path: screenshots.googleOnly, fullPage: true });

  await googleOnly.route("**/api/auth/get-session**", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
      user: {
        id: "google-only-user",
        name: "Google Only User",
        email: "google-only@example.test",
        emailVerified: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
      session: {
        id: "google-only-session",
        userId: "google-only-user",
        token: "google-only-session-token",
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      },
    }),
  }));
  await googleOnly.route("**/api/auth/list-accounts", (route) => route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify([{ id: "google-only-account", providerId: "google" }]),
  }));
  await googleOnly.goto(`${baseURL}/account`, { waitUntil: "networkidle" });
  await googleOnly.getByRole("heading", { name: "Your account", exact: true }).locator("..").getByText("google-only@example.test", { exact: true }).waitFor();
  assert.equal(await googleOnly.getByLabel("New email address").count(), 0);
  assert.equal(await googleOnly.getByLabel("New password").count(), 0);
  assert.equal(await googleOnly.getByRole("button", { name: "Save password" }).count(), 0);
  assert.equal(await googleOnly.getByRole("button", { name: "Sign out" }).count(), 1);

  process.stdout.write(`A12 Chromium desktop: PASS; labels, tab focus, autocomplete, native password length validation, and auth error message. Screenshot: ${screenshots.desktop}\n`);
  process.stdout.write(`A12 WebKit mobile 320px: PASS; editable email/password fields, autocomplete, and no horizontal overflow. Screenshot: ${screenshots.mobile}\n`);
  process.stdout.write(`Google-only capability UI: PASS; disabled signup/recovery/reset/account controls are absent; Screenshot: ${screenshots.googleOnly}\n`);

  await mobileContext.close();
  await mobile.close().catch(() => undefined);
  await desktop.close();
  await googleOnly.close();
}

try {
  await run();
} finally {
  if (webkitBrowser) await webkitBrowser.close().catch(() => undefined);
  if (chromiumBrowser) await chromiumBrowser.close().catch(() => undefined);
  if (runtime) await runtime.close().catch(() => undefined);
  const database = await import("../../api/_lib/db.ts");
  await database.closeDatabasePool();
  await pool.end();
}
