import { appendFile, readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const PRODUCTION_WORKER = "safeimagetools";
const PRODUCTION_DOMAIN = "safeimagetools.com";
const PRODUCTION_RESOURCES = [
  "safeimagetools.com",
  "premium-worker-production",
  "premium-images-production",
  "iluvimg_premium_prod",
];
const STAGING_WORKER = "safeimagetools-staging";
const STAGING_WORKER_HOST = "safeimagetools-staging.raghu250407.workers.dev";
const STAGING_SITE_ORIGIN = `https://${STAGING_WORKER_HOST}`;
const STAGING_RAILWAY_ORIGIN = "https://premium-worker-staging-staging.up.railway.app";
const EXPECTED_ACCOUNT_ID = "46fae98a8edbe57c0f2845990c3a4f59";
const EXPECTED_SECRETS = ["API_PROXY_SECRET", "RAILWAY_API_ORIGIN"];
const EXPECTED_BINDINGS = [
  { name: "API_PROXY_SECRET", type: "secret_text" },
  { name: "ASSETS", type: "assets" },
  { name: "RAILWAY_API_ORIGIN", type: "secret_text" },
];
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

export function validateStagingRailwayOrigin(value) {
  if (value === undefined) return [];
  try {
    const url = new URL(value);
    if (url.origin !== STAGING_RAILWAY_ORIGIN || url.pathname !== "/" || url.search || url.hash || url.username || url.password) {
      return ["Railway origin must be the verified premium-worker-staging service."];
    }
    return [];
  } catch {
    return ["Railway origin must be a valid staging service URL."];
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
  if (config.name !== STAGING_WORKER) errors.push("Worker name must be safeimagetools-staging.");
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
  for (const resource of PRODUCTION_RESOURCES) {
    if (serialized.includes(resource)) errors.push("Production resources are forbidden in the staging configuration.");
  }
  if (config.name === PRODUCTION_WORKER) errors.push("Production Worker is forbidden as a staging target.");
  return errors;
}

export function createStagingBootstrapConfig(config) {
  const bootstrap = { ...config };
  delete bootstrap.assets;
  delete bootstrap.secrets;
  bootstrap.main = "./cloudflare/staging-bootstrap.ts";
  return bootstrap;
}

async function cloudflareGet(accountId, path, token, { allowMissingWorker = false } = {}) {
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
    const missingWorker = response.status === 404 &&
      payload?.errors?.some((error) => Number(error?.code) === 10007);
    if (allowMissingWorker && missingWorker) return null;
    throw new Error("Cloudflare staging preflight could not verify required metadata (HTTP " + response.status + ").");
  }
  return payload.result;
}

function sortedBindings(bindings) {
  return (Array.isArray(bindings) ? bindings : [])
    .map(({ name, type }) => ({ name, type }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function verifyRemoteStagingTarget(config, token) {
  const workerDomains = await cloudflareGet(config.account_id, "/workers/domains", token);
  if (!Array.isArray(workerDomains)) throw new Error("Cloudflare Worker domain assignments could not be verified.");
  if (workerDomains.some((domain) => domain?.service === STAGING_WORKER)) {
    throw new Error("Refusing staging deployment: the staging Worker has a custom domain.");
  }
  const productionDomains = workerDomains.filter((domain) => domain?.hostname === PRODUCTION_DOMAIN);
  if (productionDomains.length !== 1 || productionDomains[0]?.service !== PRODUCTION_WORKER) {
    throw new Error("Refusing staging deployment: the production domain mapping changed.");
  }

  const accountSubdomain = await cloudflareGet(config.account_id, "/workers/subdomain", token);
  if (accountSubdomain?.subdomain !== "raghu250407") {
    throw new Error("Refusing staging deployment: the verified workers.dev account namespace changed.");
  }

  const settingsPath = "/workers/scripts/" + STAGING_WORKER + "/settings";
  const settings = await cloudflareGet(config.account_id, settingsPath, token, { allowMissingWorker: true });
  if (settings === null) return { bootstrapRequired: true };

  const [secretBindings, subdomain] = await Promise.all([
    cloudflareGet(config.account_id, "/workers/scripts/" + STAGING_WORKER + "/secrets", token),
    cloudflareGet(config.account_id, "/workers/scripts/" + STAGING_WORKER + "/subdomain", token),
  ]);
  if (!Array.isArray(secretBindings)) throw new Error("Cloudflare staging secret bindings could not be verified.");
  if (subdomain?.enabled !== true || subdomain?.previews_enabled !== false) {
    throw new Error("Refusing staging deployment: the staging workers.dev target is not isolated as expected.");
  }

  const secretNames = secretBindings
    .map((binding) => binding?.name)
    .filter((name) => typeof name === "string")
    .sort();
  const bindings = sortedBindings(settings.bindings);

  if (secretNames.length === 0 && bindings.length === 0) {
    return { bootstrapRequired: true };
  }
  if (JSON.stringify(secretNames) !== JSON.stringify([...EXPECTED_SECRETS].sort())) {
    throw new Error("Refusing staging deployment: the staging Worker has unreviewed secret bindings.");
  }
  if (JSON.stringify(bindings) !== JSON.stringify(sortedBindings(EXPECTED_BINDINGS))) {
    throw new Error("Refusing staging deployment: the staging Worker has unreviewed runtime bindings.");
  }
  return { bootstrapRequired: false };
}

async function main() {
  const args = process.argv.slice(2);
  const configPath = args[0] && !args[0].startsWith("--") ? args[0] : "wrangler.staging.jsonc";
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
    ...validateStagingRailwayOrigin(process.env.RAILWAY_API_ORIGIN),
  ];
  if (errors.length) {
    for (const error of errors) console.error("::error::" + error);
    process.exitCode = 1;
    return;
  }

  const writeBootstrapIndex = args.indexOf("--write-bootstrap-config");
  if (writeBootstrapIndex >= 0) {
    const destination = args[writeBootstrapIndex + 1] ?? ".wrangler.staging.bootstrap.jsonc";
    await writeFile(destination, JSON.stringify(createStagingBootstrapConfig(config), null, 2) + "\n", { mode: 0o600 });
    console.log("Created the no-binding staging bootstrap configuration.");
    return;
  }

  if (args.includes("--remote")) {
    const token = process.env.CLOUDFLARE_STAGING_API_TOKEN?.trim();
    if (!token) {
      console.error("::error::The staging-scoped Cloudflare token is required for remote preflight.");
      process.exitCode = 1;
      return;
    }
    try {
      const result = await verifyRemoteStagingTarget(config, token);
      const bootstrapRequired = result.bootstrapRequired ? "true" : "false";
      if (process.env.GITHUB_OUTPUT) {
        await appendFile(process.env.GITHUB_OUTPUT, `bootstrap_required=${bootstrapRequired}\n`);
      }
      console.log(`Remote staging target passed isolation checks; bootstrap_required=${bootstrapRequired}.`);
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
