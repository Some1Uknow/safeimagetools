import { fileURLToPath } from "node:url";

const SITE = "https://safeimagetools.com";
const KEY = "9bc736b82c684cb5ad9fbe872c079f07";
const KEY_URL = `${SITE}/${KEY}.txt`;
const SITEMAP_URL = `${SITE}/sitemap.xml`;
const ENDPOINT = "https://www.bing.com/indexnow";
const LIVE_FETCH_HEADERS = {
  accept: "application/xml,text/plain;q=0.9,*/*;q=0.8",
  "cache-control": "no-cache",
  "user-agent": "safeimagetools-indexnow/1.0",
};
const LIVE_FETCH_ATTEMPTS = 5;
const LIVE_FETCH_DELAYS_MS = [1000, 3000, 7000, 15000];
const LIVE_FETCH_TIMEOUT_MS = 15000;

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

function isRetryableStatus(status) {
  return status === 404 || status === 408 || status === 425 || status === 429 || status >= 500;
}

async function fetchLiveResource(
  fetchImpl,
  url,
  { sleepImpl = sleep, timeoutMs = LIVE_FETCH_TIMEOUT_MS } = {},
) {
  let lastResponse;
  let lastError;

  for (let attempt = 0; attempt < LIVE_FETCH_ATTEMPTS; attempt += 1) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetchImpl(url, {
        headers: LIVE_FETCH_HEADERS,
        signal: controller.signal,
      });
      lastResponse = response;
      if (!isRetryableStatus(response.status) || attempt === LIVE_FETCH_ATTEMPTS - 1) return response;
    } catch (error) {
      lastError = error;
      if (attempt === LIVE_FETCH_ATTEMPTS - 1) break;
    } finally {
      clearTimeout(timeout);
    }

    await sleepImpl(LIVE_FETCH_DELAYS_MS[attempt]);
  }

  if (lastResponse) return lastResponse;
  throw new Error(`Request to ${url} failed after ${LIVE_FETCH_ATTEMPTS} attempts: ${lastError?.message ?? "unknown error"}`, {
    cause: lastError,
  });
}

function parseSitemap(xml) {
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  if (!urls.length || urls.some((url) => new URL(url).origin !== SITE)) {
    throw new Error("The live sitemap has no canonical URLs or contains a foreign origin.");
  }
  return urls;
}

export async function submitIndexNow({ urls, fetchImpl = fetch, dryRun = false, sleepImpl = sleep }) {
  const [keyResponse, sitemapResponse] = await Promise.all([
    fetchLiveResource(fetchImpl, KEY_URL, { sleepImpl }),
    fetchLiveResource(fetchImpl, SITEMAP_URL, { sleepImpl }),
  ]);
  if (!keyResponse.ok || (await keyResponse.text()).trim() !== KEY) {
    throw new Error(`The live IndexNow key file is unavailable or does not match (HTTP ${keyResponse.status} at ${KEY_URL}).`);
  }
  if (!sitemapResponse.ok) {
    throw new Error(`The live sitemap is unavailable (HTTP ${sitemapResponse.status} at ${SITEMAP_URL}).`);
  }

  const liveUrls = parseSitemap(await sitemapResponse.text());
  const requested = urls.length ? [...new Set(urls)] : liveUrls;
  const liveSet = new Set(liveUrls);
  if (requested.some((url) => !liveSet.has(url))) {
    throw new Error("Every submitted URL must already be in the live canonical sitemap.");
  }
  if (dryRun) return { status: "dry-run", count: requested.length };

  const response = await fetchImpl(ENDPOINT, {
    method: "POST",
    headers: { "content-type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host: new URL(SITE).host, key: KEY, keyLocation: KEY_URL, urlList: requested }),
  });
  if (response.status !== 200 && response.status !== 202) {
    throw new Error(`IndexNow returned HTTP ${response.status}: ${(await response.text()).slice(0, 300)}`);
  }
  return { status: response.status, count: requested.length };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const specifiedUrls = args.filter((arg) => !arg.startsWith("--"));
  const result = await submitIndexNow({ urls: specifiedUrls, dryRun });
  console.log(`IndexNow ${result.status}: ${result.count} live canonical URL(s).`);
}
