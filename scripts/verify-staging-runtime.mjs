import { pathToFileURL } from "node:url";

export const STAGING_WORKER_ORIGIN = "https://safeimagetools-staging.raghu250407.workers.dev";
export const STAGING_RAILWAY_ORIGIN = "https://premium-worker-staging-staging.up.railway.app";
export const STAGING_PLANS_PATH = "/api/billing/plans";

const STAGING_WORKER_HOST = new URL(STAGING_WORKER_ORIGIN).hostname;
const EXPECTED_TEST_PRODUCTS = {
  monthly: "pdt_0NpUN0LkMTAFRCvaOUgxz",
  yearly: "pdt_0NpUNDYLcfCsmUc9y5rGs",
};
const PRODUCTION_MARKERS = [
  "safeimagetools.com",
  "premium-worker-production",
  "premium-images-production",
  "iluvimg_premium_prod",
];

export function hasStagingPlansPayload(data) {
  const monthly = data?.plans?.monthly;
  const yearly = data?.plans?.yearly;
  const starter = data?.creditPacks?.starter;
  const max = data?.creditPacks?.max;
  return Boolean(
    monthly && yearly && starter && max &&
    monthly.amountCents === 199 &&
    yearly.amountCents === 1999 &&
    starter.amountCents === 99 && starter.credits === 10 &&
    max.amountCents === 399 && max.credits === 75 &&
    data.checkoutEnabled === false,
  );
}

export function describeStagingHeaders(response) {
  return {
    status: response.status,
    redirected: response.redirected,
    contentType: response.headers.get("content-type") ?? "",
    robots: response.headers.get("x-robots-tag") ?? "",
    railwayEdge: response.headers.get("x-railway-edge") ?? "",
  };
}

function logStagingProbe(headers) {
  console.log(
    [
      `staging_api_status=${headers.status}`,
      `redirected=${headers.redirected}`,
      `content_type=${headers.contentType || "none"}`,
      `x_robots_tag=${/noindex/i.test(headers.robots) ? "noindex" : "missing"}`,
      `x_railway_edge=${headers.railwayEdge ? "present" : "missing"}`,
    ].join(" "),
  );
}

function looksLikeStagingPlansJson(body) {
  return body && typeof body === "object" && hasStagingPlansPayload(body.data);
}

export async function assertStagingRuntimeResponse(response) {
  const robots = response.headers.get("x-robots-tag") ?? "";
  if (!/noindex/i.test(robots)) throw new Error("Staging API response did not identify the non-indexable staging backend.");

  if (response.status === 401) {
    const body = await response.text();
    if (body.trim() !== "Private staging. Sign in to continue.") {
      throw new Error("Staging API returned an unexpected access response.");
    }
    return "private-staging";
  }

  if (response.status !== 200) {
    throw new Error(`Staging API returned an unexpected status (HTTP ${response.status}).`);
  }
  if (!response.headers.get("x-railway-edge")) {
    throw new Error("Staging billing API response did not confirm a Railway backend hop.");
  }
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new Error("Staging API returned an unexpected content type.");
  }
  let body;
  try {
    body = await response.json();
  } catch {
    throw new Error("Staging API returned unreadable JSON.");
  }
  if (!looksLikeStagingPlansJson(body)) {
    throw new Error("Staging API did not return the approved read-only plans and credit-pack contract.");
  }
  return "staging-api";
}

export async function assertStagingPageResponse(response, expectedText) {
  if (response.status !== 200) throw new Error(`Staging page returned an unexpected status (HTTP ${response.status}).`);
  if (response.url && new URL(response.url).origin !== STAGING_WORKER_ORIGIN) {
    throw new Error("Staging page redirected outside the staging Worker origin.");
  }
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("text/html")) {
    throw new Error("Staging page returned an unexpected content type.");
  }
  const html = await response.text();
  if (!new RegExp(expectedText, "i").test(html)) {
    throw new Error("Staging page is missing its expected rendered content.");
  }
  if (!/name=["']robots["'][^>]*content=["']noindex/i.test(html) &&
      !/content=["']noindex[^>]*name=["']robots["']/i.test(html)) {
    throw new Error("Staging page is missing its noindex directive.");
  }
  return true;
}

export async function assertStagingImageAssetResponse(response) {
  if (response.status !== 200) throw new Error(`Staging image asset returned an unexpected status (HTTP ${response.status}).`);
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("image/")) {
    throw new Error("Staging static asset returned an unexpected content type.");
  }
  return true;
}

export async function assertUnauthenticatedStagingSessionResponse(response) {
  if (response.status !== 200) throw new Error(`Staging session endpoint returned an unexpected status (HTTP ${response.status}).`);
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    throw new Error("Staging session endpoint returned an unexpected content type.");
  }
  let body;
  try {
    body = await response.json();
  } catch {
    throw new Error("Staging session endpoint returned unreadable JSON.");
  }
  if (body !== null && (body?.session !== null || body?.user !== null)) {
    throw new Error("Unauthenticated staging session check unexpectedly returned an authenticated session; response data was omitted.");
  }
  return true;
}

export async function assertStagingApiRelease(response, expectedSourceCommit) {
  if (response.status !== 200) throw new Error(`Staging API health returned HTTP ${response.status}.`);
  let body;
  try { body = await response.json(); } catch { throw new Error("Staging API health returned unreadable JSON."); }
  const release = body?.release;
  if (body?.ok !== true || release?.sourceCommit !== expectedSourceCommit ||
      !/^[a-f0-9]{64}$/i.test(release?.sourceTreeSha256 ?? "") ||
      release?.releaseId !== `${expectedSourceCommit.slice(0, 12)}-${release.sourceTreeSha256.slice(0, 12)}`) {
    throw new Error("Staging API health did not report the exact deployed source SHA and source tree digest.");
  }
  return release;
}

export function hasSponsorshipPublicStatus(value) {
  return Boolean(value && value.total === 10 && Number.isInteger(value.available) && value.available >= 0 && value.available <= 10 && typeof value.checkoutEnabled === "boolean");
}

function originHost(value) {
  try {
    return new URL(value).hostname;
  } catch {
    return "";
  }
}

function containsProductionMarker(value) {
  const lowered = value.toLowerCase();
  return PRODUCTION_MARKERS.some((marker) => lowered.includes(marker));
}

function databaseUrlErrors(value) {
  if (!value) return [];
  let database;
  try {
    database = new URL(value);
  } catch {
    return ["Staging database URL is invalid."];
  }
  const identity = `${database.hostname}${database.pathname}`.toLowerCase();
  const errors = [];
  if (database.protocol !== "postgres:" && database.protocol !== "postgresql:") {
    errors.push("Staging database URL must use PostgreSQL.");
  }
  if (!database.hostname || database.pathname.length < 2) errors.push("Staging database URL is missing its database identity.");
  if (containsProductionMarker(identity)) errors.push("Staging database URL contains a production resource marker.");
  return errors;
}

export function validateStagingBackendEnv(env) {
  const errors = [];
  const keys = [
    "RAILWAY_API_ORIGIN", "STAGING_RAILWAY_ORIGIN", "BETTER_AUTH_URL",
    "PREMIUM_SITE_ORIGIN", "PUBLIC_SITE_URL", "STAGING_PUBLIC_HOST",
    "DODO_PAYMENTS_ENVIRONMENT", "DODO_PREMIUM_MONTHLY_PRODUCT_ID",
    "DODO_PREMIUM_YEARLY_PRODUCT_ID", "DATABASE_URL", "DATABASE_UNPOOLED_URL",
  ];
  const present = keys.filter((key) => Boolean(env[key]?.trim()));
  if (present.length === 0) return { skipped: true, errors: [], present };

  const origin = env.RAILWAY_API_ORIGIN?.trim() ?? env.STAGING_RAILWAY_ORIGIN?.trim() ?? "";
  if (origin) {
    const parsed = (() => { try { return new URL(origin); } catch { return null; } })();
    if (!parsed) errors.push("Railway origin is not a valid URL.");
    else if (parsed.origin !== STAGING_RAILWAY_ORIGIN || parsed.protocol !== "https:") {
      errors.push("Railway origin must be the verified premium-worker-staging service.");
    }
    if (containsProductionMarker(origin)) errors.push("Railway origin contains a production resource marker.");
  }

  for (const key of ["BETTER_AUTH_URL", "PREMIUM_SITE_ORIGIN", "PUBLIC_SITE_URL"]) {
    const value = env[key]?.trim();
    if (!value) continue;
    if (originHost(value) !== STAGING_WORKER_HOST) errors.push("Auth and site origins must use the new staging Worker host.");
    if (containsProductionMarker(value)) errors.push("Auth or site origin contains a production resource marker.");
  }
  const stagingHost = env.STAGING_PUBLIC_HOST?.trim();
  if (stagingHost && stagingHost !== STAGING_WORKER_HOST) errors.push("Staging access host must match the new staging Worker host.");

  const dodoEnvironment = env.DODO_PAYMENTS_ENVIRONMENT?.trim();
  if (dodoEnvironment && dodoEnvironment !== "test_mode") errors.push("Dodo environment must be test_mode for staging.");
  if (env.DODO_PREMIUM_MONTHLY_PRODUCT_ID && env.DODO_PREMIUM_MONTHLY_PRODUCT_ID !== EXPECTED_TEST_PRODUCTS.monthly) {
    errors.push("Staging monthly product must use the verified Dodo test product.");
  }
  if (env.DODO_PREMIUM_YEARLY_PRODUCT_ID && env.DODO_PREMIUM_YEARLY_PRODUCT_ID !== EXPECTED_TEST_PRODUCTS.yearly) {
    errors.push("Staging annual product must use the verified Dodo test product.");
  }

  errors.push(...databaseUrlErrors(env.DATABASE_URL?.trim()));
  errors.push(...databaseUrlErrors(env.DATABASE_UNPOOLED_URL?.trim()));
  if (env.DATABASE_URL && env.PRODUCTION_DATABASE_URL && env.DATABASE_URL === env.PRODUCTION_DATABASE_URL) {
    errors.push("Staging database URL must not equal the production database URL.");
  }
  if (env.DATABASE_UNPOOLED_URL && env.PRODUCTION_DATABASE_UNPOOLED_URL && env.DATABASE_UNPOOLED_URL === env.PRODUCTION_DATABASE_UNPOOLED_URL) {
    errors.push("Staging unpooled database URL must not equal the production database URL.");
  }
  return { skipped: false, errors, present };
}

async function fetchStaging(path, { accept = "*/*" } = {}) {
  return fetch(new URL(path, STAGING_WORKER_ORIGIN), {
    method: "GET",
    headers: { Accept: accept },
    credentials: "omit",
    redirect: "follow",
    signal: AbortSignal.timeout(15_000),
  });
}

async function main() {
  const postDeploy = process.argv.includes("--post-deploy");
  const envCheck = validateStagingBackendEnv(process.env);
  if (!postDeploy) {
    if (!envCheck.skipped && envCheck.errors.length) {
      for (const error of envCheck.errors) console.error("::error::" + error);
      process.exitCode = 1;
      return;
    }
    console.log("Staging runtime probes run only after the exact staging deployment.");
    return;
  }

  if (process.env.PUBLIC_DEPLOYMENT_ENVIRONMENT !== "staging" ||
      process.env.PUBLIC_SITE_URL !== STAGING_WORKER_ORIGIN) {
    console.error("::error::Post-deploy checks must target the explicit staging Worker origin.");
    process.exitCode = 1;
    return;
  }
  if (!envCheck.skipped && envCheck.errors.length) {
    for (const error of envCheck.errors) console.error("::error::" + error);
    process.exitCode = 1;
    return;
  }

  try {
    const pages = [
      ["/", "SafeImageTools"],
      ["/sign-in", "Sign in"],
      ["/bulk-background-remover", "Bulk background remover"],
    ];
    for (const [path, marker] of pages) {
      const response = await fetchStaging(path, { accept: "text/html" });
      await assertStagingPageResponse(response, marker);
      console.log(`staging_page_ok=${path}`);
    }

    const asset = await fetchStaging("/favicon.ico");
    await assertStagingImageAssetResponse(asset);
    console.log("staging_static_asset_ok=/favicon.ico");

    const plans = await fetchStaging(STAGING_PLANS_PATH, { accept: "application/json" });
    const plansHeaders = describeStagingHeaders(plans);
    logStagingProbe(plansHeaders);
    const billingMode = await assertStagingRuntimeResponse(plans);

    const apiHealth = await fetch(new URL("/health", STAGING_RAILWAY_ORIGIN), { signal: AbortSignal.timeout(15_000) });
    const apiRelease = await assertStagingApiRelease(apiHealth, process.env.GITHUB_SHA);
    console.log(`staging_api_release=${apiRelease.releaseId} source=${apiRelease.sourceCommit}`);

    const sponsorship = await fetchStaging("/api/sponsorship/public", { accept: "application/json" });
    if (!sponsorship.ok) throw new Error(`Staging sponsorship public status returned HTTP ${sponsorship.status}.`);
    const publicStatus = await sponsorship.json();
    if (!hasSponsorshipPublicStatus(publicStatus)) {
      throw new Error("Staging sponsorship public status returned an invalid inventory or checkout contract.");
    }
    console.log(`staging_sponsorship_public=ok available=${publicStatus.available}/10 checkout_enabled=${publicStatus.checkoutEnabled}`);

    const session = await fetchStaging("/api/auth/get-session", { accept: "application/json" });
    await assertUnauthenticatedStagingSessionResponse(session);
    console.log("staging_auth_endpoint_ok=unauthenticated-read-only");

    console.log(`Staging smoke passed: pages=${pages.length}, billing=${billingMode}, api_source=${apiRelease.release.sourceCommit}.`);
  } catch (error) {
    console.error("::error::Staging post-deploy smoke failed.");
    console.error(error instanceof Error ? error.message : "staging post-deploy assertion failed");
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
