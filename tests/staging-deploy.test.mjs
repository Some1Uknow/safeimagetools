import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  assertStagingRuntimeResponse,
  hasStagingPlansPayload,
  validateStagingBackendEnv,
} from "../scripts/verify-staging-runtime.mjs";
import { validateStagingConfig, validateStagingPublicSiteUrl } from "../scripts/verify-staging-deploy.mjs";

const config = JSON.parse(await readFile(new URL("../wrangler.staging.jsonc", import.meta.url), "utf8"));

test("staging Wrangler config targets only the candidate Worker", () => {
  assert.deepEqual(validateStagingConfig(config), []);
});

test("staging public site URL is fixed to the candidate Worker", () => {
  assert.deepEqual(validateStagingPublicSiteUrl("https://safeimagetools-candidate.raghu250407.workers.dev"), []);
  assert.ok(validateStagingPublicSiteUrl("https://safeimagetools.com").length > 0);
});

test("production Worker name is rejected", () => {
  assert.ok(validateStagingConfig({ ...config, name: "safeimagetools" }).length > 0);
});

test("production host, routes, and extra resources are rejected", () => {
  assert.ok(validateStagingConfig({ ...config, routes: [{ pattern: "safeimagetools.com", custom_domain: true }] }).length > 0);
  assert.ok(validateStagingConfig({ ...config, assets: { ...config.assets, directory: "safeimagetools.com" } }).length > 0);
  assert.ok(validateStagingConfig({ ...config, kv_namespaces: [{ binding: "prod", id: "premium-images-production" }] }).length > 0);
});

test("read-only API response with staging marker is accepted", async () => {
  const response = new Response(JSON.stringify({ data: { plans: [] } }), {
    status: 200,
    headers: { "content-type": "application/json", "x-robots-tag": "noindex, nofollow" },
  });
  assert.equal(await assertStagingRuntimeResponse(response), "staging-api");
});

test("named monthly/yearly plans object is a valid staging payload", async () => {
  assert.equal(hasStagingPlansPayload({ plans: { monthly: {}, yearly: {} } }), true);
  const response = new Response(JSON.stringify({ data: { plans: { monthly: {}, yearly: {} }, creditPacks: {} } }), {
    status: 200,
    headers: { "content-type": "application/json", "x-robots-tag": "noindex, nofollow" },
  });
  assert.equal(await assertStagingRuntimeResponse(response), "staging-api");
});

test("staging backend env isolation skips when unset and rejects production markers", () => {
  assert.equal(validateStagingBackendEnv({}).skipped, true);
  const rejected = validateStagingBackendEnv({
    RAILWAY_API_ORIGIN: "https://premium-worker-production.up.railway.app",
    BETTER_AUTH_URL: "https://safeimagetools.com",
    DODO_PAYMENTS_ENVIRONMENT: "live_mode",
    DATABASE_URL: "postgres://iluvimg_premium_prod@db/iluvimg_premium_prod",
  });
  assert.equal(rejected.skipped, false);
  assert.ok(rejected.errors.length > 0);
  const accepted = validateStagingBackendEnv({
    RAILWAY_API_ORIGIN: "https://premium-worker-staging-staging.up.railway.app",
    BETTER_AUTH_URL: "https://safeimagetools-candidate.raghu250407.workers.dev",
    DODO_PAYMENTS_ENVIRONMENT: "test_mode",
    DATABASE_URL: "postgres://neondb_owner@ep-example/neondb",
  });
  assert.deepEqual(accepted.errors, []);
});

test("private staging response is accepted only with the staging marker", async () => {
  const response = new Response("Private staging. Sign in to continue.", {
    status: 401,
    headers: { "content-type": "text/plain", "x-robots-tag": "noindex, nofollow" },
  });
  assert.equal(await assertStagingRuntimeResponse(response), "private-staging");
});

test("production and proxy failure responses are rejected", async () => {
  await assert.rejects(assertStagingRuntimeResponse(new Response(JSON.stringify({ data: { plans: [] } }), {
    status: 200,
    headers: { "content-type": "application/json" },
  })));
  await assert.rejects(assertStagingRuntimeResponse(new Response("forbidden", {
    status: 403,
    headers: { "x-robots-tag": "noindex, nofollow" },
  })));
});
