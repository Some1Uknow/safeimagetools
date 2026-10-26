import { pathToFileURL } from "node:url";

const STAGING_WORKER_ORIGIN = "https://safeimagetools-candidate.raghu250407.workers.dev";
const STAGING_PLANS_PATH = "/api/billing/plans";
const PRODUCTION_MARKERS = [
  "safeimagetools.com",
  "premium-worker-production",
  "premium-images-production",
  "iluvimg_premium_prod",
];

export function hasStagingPlansPayload(data) {
  const plans = data?.plans;
  if (Array.isArray(plans)) return true;
  return Boolean(plans && typeof plans === "object" && !Array.isArray(plans) && ("monthly" in plans || "yearly" in plans));
}

export function describeCandidateHeaders(response) {
  return {
    status: response.status,
    redirected: response.redirected,
    location: response.headers.get("location") ?? "",
    contentType: response.headers.get("content-type") ?? "",
    robots: response.headers.get("x-robots-tag") ?? "",
    railwayEdge: response.headers.get("x-railway-edge") ?? "",
  };
}

export function logCandidateProbe(headers) {
  console.log(
    [
      `candidate_status=${headers.status}`,
      `redirected=${headers.redirected}`,
      `location=${headers.location ? "set" : "none"}`,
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
  if (!/noindex/i.test(robots)) throw new Error("Candidate response did not identify the staging backend.");

  if (response.status === 401) {
    const body = await response.text();
    if (body.trim() !== "Private staging. Sign in to continue.") {
      throw new Error("Candidate returned an unexpected staging access response.");
    }
    return "private-staging";
  }

  if (response.status === 200) {
    const contentType = response.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().includes("application/json")) {
      throw new Error("Candidate returned an unexpected staging API response.");
    }
    let body;
    try {
      body = await response.json();
    } catch {
      throw new Error("Candidate returned an unreadable staging API response.");
    }
    if (!looksLikeStagingPlansJson(body)) {
      throw new Error("Candidate did not return the expected read-only staging API shape.");
    }
    return "staging-api";
  }
  throw new Error(`Candidate did not return the staging-only API status (HTTP ${response.status}).`);
}

const FORBIDDEN_ORIGIN_HOSTS = new Set(["safeimagetools.com", "www.safeimagetools.com", "www.iloveimg.fun"]);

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

export function validateStagingBackendEnv(env) {
  const errors = [];
  const origin = env.RAILWAY_API_ORIGIN?.trim() ?? env.STAGING_RAILWAY_ORIGIN?.trim() ?? "";
  const site = env.BETTER_AUTH_URL?.trim() || env.PREMIUM_SITE_ORIGIN?.trim() || env.PUBLIC_SITE_URL?.trim() || "";
  const dodo = env.DODO_PAYMENTS_ENVIRONMENT?.trim() ?? "";
  const database = env.DATABASE_URL?.trim() || env.DATABASE_UNPOOLED_URL?.trim() || "";

  const present = ["RAILWAY_API_ORIGIN", "STAGING_RAILWAY_ORIGIN", "BETTER_AUTH_URL", "PREMIUM_SITE_ORIGIN", "PUBLIC_SITE_URL", "DODO_PAYMENTS_ENVIRONMENT", "DATABASE_URL", "DATABASE_UNPOOLED_URL"]
    .filter((key) => Boolean(env[key]?.trim()));

  if (present.length === 0) {
    return { skipped: true, errors: [], present };
  }

  if (origin) {
    const host = originHost(origin);
    if (!host) errors.push("Railway origin is not a valid URL.");
    if (FORBIDDEN_ORIGIN_HOSTS.has(host)) errors.push("Railway origin must not be a production website host.");
    if (containsProductionMarker(origin)) errors.push("Railway origin contains a production resource marker.");
    if (host && !host.endsWith(".up.railway.app") && !host.endsWith(".railway.app")) {
      errors.push("Railway origin host is not a Railway staging hostname.");
    }
  }

  if (site) {
    const host = originHost(site);
    if (host !== "safeimagetools-candidate.raghu250407.workers.dev") {
      errors.push("Auth/site origin must be the candidate workers.dev host.");
    }
    if (containsProductionMarker(site)) errors.push("Auth/site origin contains a production resource marker.");
  }

  if (dodo) {
    if (dodo !== "test_mode") errors.push("Dodo environment must be test_mode for staging.");
  }

  if (database) {
    if (containsProductionMarker(database)) errors.push("Database URL contains a production identity marker.");
    if (!/neondb/i.test(database) && !/staging/i.test(database)) {
      errors.push("Database URL does not carry a staging identity marker.");
    }
  }

  return { skipped: false, errors, present };
}

async function probeCandidate() {
  const response = await fetch(STAGING_WORKER_ORIGIN + STAGING_PLANS_PATH, {
    method: "GET",
    headers: { Accept: "application/json" },
    redirect: "manual",
    signal: AbortSignal.timeout(15_000),
  });
  return { response, headers: describeCandidateHeaders(response) };
}

async function main() {
  const postDeploy = process.argv.includes("--post-deploy");
  const envCheck = validateStagingBackendEnv(process.env);
  if (envCheck.skipped) {
    console.log("Staging backend env isolation skipped: no Railway/auth/Dodo/database values in this job.");
  } else if (envCheck.errors.length) {
    for (const error of envCheck.errors) console.error("::error::" + error);
    process.exitCode = 1;
    return;
  } else {
    console.log(`Staging backend env isolation passed for ${envCheck.present.length} configured keys.`);
  }

  let probe;
  try {
    probe = await probeCandidate();
  } catch (error) {
    logCandidateProbe({
      status: 0,
      redirected: false,
      location: "",
      contentType: "",
      robots: "",
      railwayEdge: "",
    });
    const message = error instanceof Error ? error.message : "candidate probe failed";
    if (postDeploy) {
      console.error("::error::Candidate Worker did not confirm a safe staging backend after deployment.");
      console.error(message);
      process.exitCode = 1;
    } else {
      console.log(`Existing candidate probe could not connect (${message}). Pre-deploy CI does not require the live Worker to match this SHA.`);
    }
    return;
  }

  logCandidateProbe(probe.headers);

  if (!postDeploy) {
    console.log("Existing candidate probe complete. Pre-deploy CI does not require the live Worker to already serve this SHA.");
    return;
  }

  try {
    const identity = await assertStagingRuntimeResponse(probe.response);
    console.log(`Candidate Worker confirmed the staging-only API signature (${identity}).`);
  } catch (error) {
    console.error("::error::Candidate Worker did not confirm a safe staging backend after deployment.");
    console.error(error instanceof Error ? error.message : "staging runtime assertion failed");
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
