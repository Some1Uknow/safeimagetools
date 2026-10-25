import { pathToFileURL } from "node:url";

const STAGING_WORKER_ORIGIN = "https://safeimagetools-candidate.raghu250407.workers.dev";
const STAGING_PLANS_PATH = "/api/billing/plans";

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
    if (!Array.isArray(body?.data?.plans)) {
      throw new Error("Candidate did not return the expected read-only staging API shape.");
    }
    return "staging-api";
  }
  throw new Error("Candidate did not return the staging-only API status.");
}

async function main() {
  try {
    const response = await fetch(STAGING_WORKER_ORIGIN + STAGING_PLANS_PATH, {
      method: "GET",
      headers: { Accept: "application/json" },
      redirect: "manual",
      signal: AbortSignal.timeout(15_000),
    });
    await assertStagingRuntimeResponse(response);
    console.log("Candidate Worker confirmed the staging-only API signature.");
  } catch {
    console.error("::error::Candidate Worker did not confirm a safe staging backend; refusing deployment.");
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
