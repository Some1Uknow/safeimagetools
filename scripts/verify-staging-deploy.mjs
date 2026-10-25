import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const PRODUCTION_WORKER = "safeimagetools";
const PRODUCTION_DOMAIN = "safeimagetools.com";
const STAGING_WORKER = "safeimagetools-candidate";
const STAGING_SITE_ORIGIN = "https://safeimagetools-candidate.raghu250407.workers.dev";
const EXPECTED_ACCOUNT_ID = "46fae98a8edbe57c0f2845990c3a4f59";
const EXPECTED_SECRETS = ["API_PROXY_SECRET", "RAILWAY_API_ORIGIN"];
const ALLOWED_CONFIG_KEYS = new Set([
  "$schema", "name", "account_id", "main", "compatibility_date",
  "workers_dev", "preview_urls", "keep_vars", "upload_source_maps", "assets", "secrets",
]);

export function validateStagingPublicSiteUrl(value) {
  if (value === undefined) return [];
  try {
    const url = new URL(value);
    if (url.origin !== STAGING_SITE_ORIGIN || url.pathname !== "/" || url.search || url.hash) {
      return ["Public site origin must be the verified staging Worker URL."];
    }
    return [];
  } catch {
    return ["Public site origin must be a valid staging URL."];
  }
}

export function validateStagingConfig(config) {
  const errors = [];
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    return ["Configuration must be a JSON object."];
  }
  for (const key of Object.keys(config)) {
    if (!ALLOWED_CONFIG_KEYS.has(key)) errors.push("Unexpected Wrangler configuration key.");
  }
  if (config.name !== STAGING_WORKER) errors.push("Worker name must be the staging candidate.");
  if (config.account_id !== EXPECTED_ACCOUNT_ID) errors.push("Cloudflare account does not match the verified staging account.");
  if (config.main !== "./cloudflare/worker.ts") errors.push("Worker entrypoint does not match the reviewed application entrypoint.");
  if (process.env.PUBLIC_DEPLOYMENT_ENVIRONMENT && process.env.PUBLIC_DEPLOYMENT_ENVIRONMENT !== "staging") errors.push("Build environment must be staging.");
  if (config.workers_dev !== true) errors.push("The staging workers.dev endpoint must be enabled.");
  if (config.preview_urls !== false) errors.push("Version preview URLs must remain disabled.");
  if (config.keep_vars !== true) errors.push("Staging dashboard variables must be preserved.");
  if (config.upload_source_maps !== true) errors.push("Source map upload must remain enabled for the staging build.");
  if (config.route !== undefined || config.routes !== undefined) errors.push("Staging must not define Worker routes.");
  if (config.assets && Object.keys(config.assets).some((key) => !["directory", "binding", "run_worker_first"].includes(key))) {
    errors.push("Unexpected static asset routing configuration.");
  }
  if (config.secrets && Object.keys(config.secrets).some((key) => key !== "required")) {
    errors.push("Unexpected secret configuration.");
  }
  if (config.assets?.directory !== "./dist" || config.assets?.binding !== "ASSETS") {
    errors.push("Static assets must use the verified staging build output.");
  }
  if (JSON.stringify(config.assets?.run_worker_first) !== JSON.stringify(["/api/*"])) {
    errors.push("Only API paths may be routed through the staging Worker.");
  }
  const requiredSecrets = config.secrets?.required;
  if (!Array.isArray(requiredSecrets) ||
      JSON.stringify([...requiredSecrets].sort()) !== JSON.stringify([...EXPECTED_SECRETS].sort())) {
    errors.push("Staging must require only its API proxy and Railway origin bindings.");
  }
  const serialized = JSON.stringify(config).toLowerCase();
  if (serialized.includes(PRODUCTION_DOMAIN)) errors.push("Production domain is forbidden in the staging configuration.");
  for (const resource of ["premium-worker-production", "premium-images-production"]) {
    if (serialized.includes(resource)) errors.push("Production resource is forbidden in the staging configuration.");
  }
  if (config.name === PRODUCTION_WORKER) errors.push("Production Worker is forbidden as a staging target.");
  return errors;
}

async function cloudflareGet(accountId, path, token) {
  const response = await fetch("https://api.cloudflare.com/client/v4/accounts/" + accountId + path, {
    method: "GET",
    headers: { Authorization: "Bearer " + token, Accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
  });
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error("Cloudflare staging preflight returned an unreadable response.");
  }
  if (!response.ok || payload?.success !== true) {
    throw new Error("Cloudflare staging preflight could not verify required metadata (HTTP " + response.status + ").");
  }
  return payload.result;
}

export async function verifyRemoteStagingTarget(config, token) {
  const secretBindings = await cloudflareGet(
    config.account_id,
    "/workers/scripts/" + STAGING_WORKER + "/secrets",
    token,
  );
  if (!Array.isArray(secretBindings)) throw new Error("Cloudflare staging secret bindings could not be verified.");
  const names = secretBindings.map((binding) => binding?.name).filter((name) => typeof name === "string").sort();
  if (JSON.stringify(names) !== JSON.stringify([...EXPECTED_SECRETS].sort())) {
    throw new Error("Refusing staging deployment: candidate Worker has unreviewed secret bindings.");
  }

  const workerDomains = await cloudflareGet(config.account_id, "/workers/domains", token);
  if (!Array.isArray(workerDomains)) throw new Error("Cloudflare Worker domain assignments could not be verified.");
  if (workerDomains.some((domain) => domain?.service === STAGING_WORKER)) {
    throw new Error("Refusing staging deployment: the candidate Worker has a custom domain.");
  }
  const productionDomain = workerDomains.find((domain) => domain?.hostname === PRODUCTION_DOMAIN);
  if (productionDomain?.service !== PRODUCTION_WORKER) {
    throw new Error("Refusing staging deployment: the production domain mapping changed.");
  }

  const subdomain = await cloudflareGet(
    config.account_id,
    "/workers/scripts/" + STAGING_WORKER + "/subdomain",
    token,
  );
  if (subdomain?.enabled !== true || subdomain?.previews_enabled !== false) {
    throw new Error("Refusing staging deployment: the candidate workers.dev target is not isolated as expected.");
  }
}

async function main() {
  const configPath = process.argv[2] && !process.argv[2].startsWith("--")
    ? process.argv[2]
    : "wrangler.staging.jsonc";
  let config;
  try {
    config = JSON.parse(await readFile(configPath, "utf8"));
  } catch {
    console.error("Staging Wrangler configuration is not valid JSON.");
    process.exitCode = 1;
    return;
  }
  const errors = [
    ...validateStagingConfig(config),
    ...validateStagingPublicSiteUrl(process.env.PUBLIC_SITE_URL),
  ];
  if (errors.length) {
    for (const error of errors) console.error("::error::" + error);
    process.exitCode = 1;
    return;
  }
  if (process.argv.includes("--remote")) {
    const token = process.env.CLOUDFLARE_STAGING_API_TOKEN?.trim();
    if (!token) {
      console.error("::error::The staging-scoped Cloudflare token is required for remote preflight.");
      process.exitCode = 1;
      return;
    }
    try {
      await verifyRemoteStagingTarget(config, token);
    } catch (error) {
      console.error("::error::" + (error instanceof Error ? error.message : "Cloudflare staging target verification failed."));
      process.exitCode = 1;
      return;
    }
  }
  console.log("Staging Worker configuration passed target validation.");
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
