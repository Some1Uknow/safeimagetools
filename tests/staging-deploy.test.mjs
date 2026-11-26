import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  assertStagingImageAssetResponse,
  assertStagingApiRelease,
  assertStagingPageResponse,
  assertStagingRuntimeResponse,
  assertUnauthenticatedStagingSessionResponse,
  hasSponsorshipPublicStatus,
  hasStagingPlansPayload,
  validateStagingBackendEnv,
} from "../scripts/verify-staging-runtime.mjs";
import {
  validateStagingConfig,
  createStagingBootstrapConfig,
  validateStagingPublicSiteUrl,
  validateStagingRailwayOrigin,
  verifyRemoteStagingTarget,
} from "../scripts/verify-staging-deploy.mjs";
import {
  injectReleaseProvenanceDockerfile,
  PREMIUM_DOCKERFILE_PATH,
} from "../scripts/release-provenance-dockerfile.mjs";
import { applyVercelPreviewDefaults } from "../lib/build-environment.ts";

const config = JSON.parse(await readFile(new URL("../wrangler.staging.jsonc", import.meta.url), "utf8"));
const plansPayload = {
  data: {
    plans: {
      monthly: { amountCents: 199, currency: "USD", interval: "month" },
      yearly: { amountCents: 1999, currency: "USD", interval: "year" },
    },
    creditPacks: {
      starter: { amountCents: 99, credits: 10 },
      max: { amountCents: 399, credits: 75 },
    },
    checkoutEnabled: false,
  },
};

test("staging Wrangler config targets only the new staging Worker", () => {
  assert.deepEqual(validateStagingConfig(config), []);
  assert.equal(config.name, "safeimagetools-staging");
});

test("staging asset 404 handling accepts only the reviewed 404 page", () => {
  assert.deepEqual(validateStagingConfig({ ...config, assets: { ...config.assets, not_found_handling: "404-page" } }), []);
  for (const value of ["single-page-app", "not-found", "", null]) {
    assert.ok(validateStagingConfig({ ...config, assets: { ...config.assets, not_found_handling: value } }).length > 0, `not_found_handling=${String(value)} must be rejected`);
  }
});

test("staging runs on every change and production runs when database migrations change", async () => {
  const staging = await readFile(new URL("../.github/workflows/staging-deploy.yml", import.meta.url), "utf8");
  assert.doesNotMatch(staging, /^\s+paths:$/m, "staging-deploy.yml must not filter paths");

  const production = await readFile(new URL("../.github/workflows/production-checks.yml", import.meta.url), "utf8");
  const migrationFilters = production.match(/^\s+- "database\/\*\*"$/gm) ?? [];
  assert.equal(migrationFilters.length, 2, "production-checks.yml must include migrations in its PR and push path filters");
});

test("production sponsorship UI release state persists across ordinary main builds", async () => {
  const production = await readFile(new URL("../.github/workflows/production-checks.yml", import.meta.url), "utf8");
  assert.match(production, /PUBLIC_SPONSORSHIP_RELEASE_ENABLED:\s*\$\{\{\s*vars\.PUBLIC_SPONSORSHIP_RELEASE_ENABLED\s*==\s*'true'/);
  assert.doesNotMatch(production, /inputs\.enable_sponsorship_ui/, "a one-run dispatch input would reset the UI on the next main push");
});

test("staging public site URL is fixed to the new Worker", () => {
  assert.deepEqual(validateStagingPublicSiteUrl("https://safeimagetools-staging.raghu250407.workers.dev"), []);
  assert.ok(validateStagingPublicSiteUrl("https://safeimagetools-candidate.raghu250407.workers.dev").length > 0);
  assert.ok(validateStagingPublicSiteUrl("https://safeimagetools.com").length > 0);
});

test("Vercel previews use their own origin and stay noindex with sponsorship disabled", () => {
  const preview = { VERCEL_ENV: "preview", VERCEL_URL: "iluvimg-staging-abc.vercel.app" };
  applyVercelPreviewDefaults(preview);
  assert.equal(preview.PUBLIC_SITE_URL, "https://iluvimg-staging-abc.vercel.app");
  assert.equal(preview.PUBLIC_DEPLOYMENT_ENVIRONMENT, "staging");
  assert.equal(preview.PUBLIC_SPONSORSHIP_RELEASE_ENABLED, "false");

  const production = { VERCEL_ENV: "production", PUBLIC_SITE_URL: "https://safeimagetools.com" };
  applyVercelPreviewDefaults(production);
  assert.equal(production.PUBLIC_SITE_URL, "https://safeimagetools.com");
  assert.equal(production.PUBLIC_DEPLOYMENT_ENVIRONMENT, undefined);
});

test("staging API provenance must match the exact source commit and complete bundle digest", async () => {
  const sourceCommit = "a".repeat(40);
  const sourceTreeSha256 = "b".repeat(64);
  const releaseId = `${sourceCommit.slice(0, 12)}-${sourceTreeSha256.slice(0, 12)}`;
  const release = await assertStagingApiRelease(new Response(JSON.stringify({
    ok: true,
    release: { sourceCommit, sourceTreeSha256, releaseId },
  }), { status: 200 }), sourceCommit);
  assert.equal(release.sourceCommit, sourceCommit);
  assert.equal(release.releaseId, releaseId);
  await assert.rejects(assertStagingApiRelease(new Response(JSON.stringify({
    ok: true,
    release: { sourceCommit: "c".repeat(40), sourceTreeSha256, releaseId },
  }), { status: 200 }), sourceCommit), /exact deployed source SHA/);
  assert.equal(hasSponsorshipPublicStatus({ total: 6, available: 6, checkoutEnabled: false }), true);
  for (const status of [
    { total: 6, available: 7, checkoutEnabled: true },
    { total: 6, available: 0, checkoutEnabled: "false" },
    { total: 10, available: 0, checkoutEnabled: false },
    { total: 5, available: 0, checkoutEnabled: false },
  ]) assert.equal(hasSponsorshipPublicStatus(status), false);
});

test("release provenance is injected into the Dockerfile Railway builds", async () => {
  const source = await readFile(new URL("../background-service/Dockerfile", import.meta.url), "utf8");
  const bundled = injectReleaseProvenanceDockerfile(source);
  assert.equal(PREMIUM_DOCKERFILE_PATH, "background-service/Dockerfile");
  assert.match(bundled, /COPY lib\/premium-pricing\.ts lib\/image-preview-settings\.ts lib\/sponsorship-policy\.ts lib\/sponsorship-contract\.ts \.\/lib\//);
  assert.match(bundled, /COPY lib\/i18n\/locales\.ts \.\/lib\/i18n\//);
  const releaseScript = await readFile(new URL("../scripts/prepare-premium-release.mjs", import.meta.url), "utf8");
  assert.match(releaseScript, /lib\/sponsorship-contract\.ts/);
  assert.match(bundled, /COPY background-service \.\/background-service\nCOPY release-provenance\.json \/app\/release-provenance\.json/);
  assert.throws(() => injectReleaseProvenanceDockerfile("FROM node:24\n"), /background-service copy step/);
});

test("staging API proxy origin is fixed to the Railway staging service", () => {
  assert.deepEqual(validateStagingRailwayOrigin("https://premium-worker-staging-staging.up.railway.app"), []);
  assert.ok(validateStagingRailwayOrigin("https://premium-worker-production-production.up.railway.app").length > 0);
});

test("production Worker name is rejected", () => {
  assert.ok(validateStagingConfig({ ...config, name: "safeimagetools" }).length > 0);
});

test("production host, routes, and extra resources are rejected", () => {
  assert.ok(validateStagingConfig({ ...config, routes: [{ pattern: "safeimagetools.com", custom_domain: true }] }).length > 0);
  assert.ok(validateStagingConfig({ ...config, assets: { ...config.assets, directory: "safeimagetools.com" } }).length > 0);
  assert.ok(validateStagingConfig({ ...config, kv_namespaces: [{ binding: "prod", id: "premium-images-production" }] }).length > 0);
});

test("bootstrap config uses the same staging target without assets or secret requirements", () => {
  const bootstrap = createStagingBootstrapConfig(config);
  assert.equal(bootstrap.name, "safeimagetools-staging");
  assert.equal(bootstrap.account_id, config.account_id);
  assert.equal(bootstrap.main, "./cloudflare/staging-bootstrap.ts");
  assert.equal(bootstrap.workers_dev, true);
  assert.equal(bootstrap.preview_urls, false);
  assert.equal("assets" in bootstrap, false);
  assert.equal("secrets" in bootstrap, false);
  assert.equal("routes" in bootstrap, false);
});

test("remote preflight uses only the individually scoped staging Worker API", async () => {
  const originalFetch = globalThis.fetch;
  const requestedPaths = [];
  globalThis.fetch = async (input) => {
    const url = new URL(input);
    requestedPaths.push(url.pathname);
    const result = url.pathname.endsWith("/settings")
      ? { bindings: [] }
      : url.pathname.endsWith("/secrets")
        ? []
        : { enabled: true, previews_enabled: false };
    return new Response(JSON.stringify({ success: true, result }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  try {
    const result = await verifyRemoteStagingTarget(config, "test-token");
    assert.deepEqual(result, { bootstrapRequired: true });
    assert.equal(requestedPaths.length, 3);
    assert.ok(requestedPaths.every((path) => path.includes("/workers/scripts/safeimagetools-staging/")));
    assert.ok(requestedPaths.every((path) => !path.endsWith("/workers/domains") && !path.endsWith("/workers/subdomain")));
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("remote preflight refuses to create a missing Worker with a scoped deployment token", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    success: false,
    errors: [{ code: 10007, message: "Worker does not exist." }],
  }), { status: 404, headers: { "content-type": "application/json" } });
  try {
    await assert.rejects(verifyRemoteStagingTarget(config, "test-token"), /pre-create the fail-closed staging Worker/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("read-only staging billing response must keep approved prices and packs", async () => {
  assert.equal(hasStagingPlansPayload(plansPayload.data), true);
  assert.equal(hasStagingPlansPayload({ ...plansPayload.data, plans: { ...plansPayload.data.plans, monthly: { amountCents: 1 } } }), false);
  const response = new Response(JSON.stringify(plansPayload), {
    status: 200,
    headers: { "content-type": "application/json", "x-robots-tag": "noindex, nofollow", "x-railway-edge": "staging-test" },
  });
  assert.equal(await assertStagingRuntimeResponse(response), "staging-api");
  await assert.rejects(assertStagingRuntimeResponse(new Response(JSON.stringify(plansPayload), {
    status: 200,
    headers: { "content-type": "application/json", "x-robots-tag": "noindex, nofollow" },
  })), /did not confirm a Railway backend hop/);
});

test("staging page, static asset, and unauthenticated session checks are read-only", async () => {
  const page = new Response('<html><head><meta name="robots" content="noindex,nofollow"></head><body>Bulk Background Remover</body></html>', {
    status: 200,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
  assert.equal(await assertStagingPageResponse(page, "Bulk Background Remover"), true);
  assert.equal(await assertStagingImageAssetResponse(new Response("png", {
    status: 200,
    headers: { "content-type": "image/png" },
  })), true);
  assert.equal(await assertUnauthenticatedStagingSessionResponse(new Response("null", {
    status: 200,
    headers: { "content-type": "application/json" },
  })), true);
  await assert.rejects(assertUnauthenticatedStagingSessionResponse(new Response(JSON.stringify({ session: { id: "omitted" }, user: { id: "omitted" } }), {
    status: 200,
    headers: { "content-type": "application/json" },
  })), /authenticated session; response data was omitted/);
});

test("staging backend environment rejects production origin, billing mode, and products", () => {
  const rejected = validateStagingBackendEnv({
    RAILWAY_API_ORIGIN: "https://premium-worker-production.up.railway.app",
    BETTER_AUTH_URL: "https://safeimagetools.com",
    DODO_PAYMENTS_ENVIRONMENT: "live_mode",
    DODO_PREMIUM_MONTHLY_PRODUCT_ID: "live-product",
    DATABASE_URL: "postgres://iluvimg_premium_prod@db/iluvimg_premium_prod",
  });
  assert.equal(rejected.skipped, false);
  assert.ok(rejected.errors.length > 0);
});

test("verified staging backend settings accept only the staging service, site, and Dodo sandbox", () => {
  const accepted = validateStagingBackendEnv({
    RAILWAY_API_ORIGIN: "https://premium-worker-staging-staging.up.railway.app",
    BETTER_AUTH_URL: "https://safeimagetools-staging.raghu250407.workers.dev",
    PREMIUM_SITE_ORIGIN: "https://safeimagetools-staging.raghu250407.workers.dev",
    PUBLIC_SITE_URL: "https://safeimagetools-staging.raghu250407.workers.dev",
    STAGING_PUBLIC_HOST: "safeimagetools-staging.raghu250407.workers.dev",
    DODO_PAYMENTS_ENVIRONMENT: "test_mode",
    DODO_PREMIUM_MONTHLY_PRODUCT_ID: "pdt_0NpUN0LkMTAFRCvaOUgxz",
    DODO_PREMIUM_YEARLY_PRODUCT_ID: "pdt_0NpUNDYLcfCsmUc9y5rGs",
    DATABASE_URL: "postgres://neondb_owner@ep-stage-example/neondb",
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
  await assert.rejects(assertStagingRuntimeResponse(new Response(JSON.stringify(plansPayload), {
    status: 200,
    headers: { "content-type": "application/json" },
  })));
  await assert.rejects(assertStagingRuntimeResponse(new Response("forbidden", {
    status: 403,
    headers: { "x-robots-tag": "noindex, nofollow" },
  })));
});
