import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { databasePoolOptions } from "../../api/_lib/db.ts";
import { isPremiumCheckoutAllowedForUser, parsePremiumCheckoutAccountAllowlist } from "../../api/_lib/billing.ts";
import { createDodoClient } from "../../api/_lib/dodo-client.ts";

test("all production database pools verify TLS despite URL sslmode overrides", () => {
  for (const mode of ["require", "prefer", "verify-full", "no-verify"]) {
    const config = databasePoolOptions(`postgresql://user:password@db.example.test/db?sslmode=${mode}&application_name=worker&uselibpqcompat=true`, 2, {NODE_ENV:"production"});
    assert.deepEqual(config.ssl, {rejectUnauthorized:true});
    const url = new URL(config.connectionString!);
    assert.equal(url.searchParams.has("sslmode"),false);
    assert.equal(url.searchParams.has("uselibpqcompat"),false);
    assert.equal(url.searchParams.get("application_name"),"worker");
    assert.equal(config.max,2);
  }
  assert.throws(() => databasePoolOptions("postgresql://db.example.test/db?sslmode=disable",1,{NODE_ENV:"production"}), /must use TLS/);
  assert.throws(() => databasePoolOptions("https://db.example.test/db",1,{}), /PostgreSQL/);
  assert.equal(databasePoolOptions("postgresql://127.0.0.1/test",1,{NODE_ENV:"test"}).ssl,undefined);
});

test("production billing refuses sandbox mode and custom provider endpoints", () => {
  const base = {DODO_PAYMENTS_API_KEY:"test-only-not-a-real-key",DODO_PAYMENTS_ENVIRONMENT:"test_mode",NODE_ENV:"production"};
  assert.throws(()=>createDodoClient({...base,PREMIUM_DEPLOYMENT_ENVIRONMENT:"production"}), /not configured/);
  assert.throws(()=>createDodoClient({...base,VERCEL_ENV:"production"}), /not configured/);
  assert.throws(()=>createDodoClient({...base,DODO_PAYMENTS_BASE_URL:"https://other.example.test"}), /not configured/);
  assert.ok(createDodoClient(base),"staging production runtime may explicitly use test mode");
  assert.ok(createDodoClient({...base,NODE_ENV:"test",DODO_PAYMENTS_BASE_URL:"http://127.0.0.1:1234"}),"local mock endpoint is confined to tests");
});

test("worker job module imports without loading Google/auth runtime", () => {
  const env = {...process.env};
  for (const key of ["BETTER_AUTH_URL", "BETTER_AUTH_SECRET", "GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]) delete env[key];
  execFileSync(process.execPath, ["--experimental-strip-types", "--input-type=module", "-e", "await import('./api/_lib/image-jobs.ts')"], {env, stdio:"pipe"});
});

test("Railway runtime does not apply migrations automatically and keeps the explicit migration command", () => {
  const startup = readFileSync(new URL("../../background-service/index.mjs", import.meta.url), "utf8");
  const image = readFileSync(new URL("../../background-service/Dockerfile", import.meta.url), "utf8");
  const packageJson = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"));
  assert.doesNotMatch(startup, /applyMigrations|db-migrate/);
  assert.doesNotMatch(image, /COPY database\/migrations|COPY scripts\/migrations\.mjs/);
  assert.equal(packageJson.scripts["db:migrate"], "node scripts/db-migrate.mjs");
  const migrationCommand = readFileSync(new URL("../../scripts/db-migrate.mjs", import.meta.url), "utf8");
  assert.match(migrationCommand, /applyMigrations\(pool\)/);
});


test("subscription product validation rejects a one-cycle total term", async () => {
  const { validatePlanProducts } = await import("../../api/_lib/billing.ts");
  const products = ["monthly", "yearly"].map(plan => ({
    plan: plan as "monthly" | "yearly", id: `pdt_${plan}`,
    product: { is_recurring: true, product_id: `pdt_${plan}`, business_id: "bus_test", price: {
      type: "recurring_price", currency: "USD", price: plan === "monthly" ? 199 : 1999,
      payment_frequency_count: 1, payment_frequency_interval: plan === "monthly" ? "Month" : "Year",
      subscription_period_count: 10, subscription_period_interval: "Year", trial_period_days: 0,
    }},
  }));
  validatePlanProducts(products, "bus_test");
  for (const original of products) {
    const product = structuredClone(original);
    product.product.price.subscription_period_count = 1;
    product.product.price.subscription_period_interval = product.plan === "monthly" ? "Month" : "Year";
    assert.throws(() => validatePlanProducts([product], "bus_test"));
  }
});


test("public checkout rollout allows ordinary verified customers while preserving auth and flag checks", () => {
  const config = { checkoutEnabled: true, checkoutAccountAllowlist: parsePremiumCheckoutAccountAllowlist("*") };
  assert.equal(isPremiumCheckoutAllowedForUser({ id: "ordinary-customer", emailVerified: true }, config), true);
  assert.equal(isPremiumCheckoutAllowedForUser({ id: "ordinary-customer", emailVerified: false }, config), false);
  assert.equal(isPremiumCheckoutAllowedForUser(null, config), false);
  assert.equal(isPremiumCheckoutAllowedForUser({ id: "ordinary-customer", emailVerified: true }, { ...config, checkoutEnabled: false }), false);
  assert.equal(isPremiumCheckoutAllowedForUser({ id: "ordinary-customer", emailVerified: true }, { ...config, checkoutAccountAllowlist: ["canary-only"] }), false);
});
