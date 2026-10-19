import { fileURLToPath } from "node:url";

const SITE = "https://safeimagetools.com";
const KEY = "9bc736b82c684cb5ad9fbe872c079f07";
const KEY_URL = `${SITE}/${KEY}.txt`;
const ENDPOINT = "https://www.bing.com/indexnow";

function parseSitemap(xml) {
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  if (!urls.length || urls.some((url) => new URL(url).origin !== SITE)) {
    throw new Error("The live sitemap has no canonical URLs or contains a foreign origin.");
  }
  return urls;
}

export async function submitIndexNow({ urls, fetchImpl = fetch, dryRun = false }) {
  const [keyResponse, sitemapResponse] = await Promise.all([
    fetchImpl(KEY_URL),
    fetchImpl(`${SITE}/sitemap.xml`),
  ]);
  if (!keyResponse.ok || (await keyResponse.text()).trim() !== KEY) {
    throw new Error("The live IndexNow key file is unavailable or does not match.");
  }
  if (!sitemapResponse.ok) throw new Error("The live sitemap is unavailable.");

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
