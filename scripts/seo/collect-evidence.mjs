import fs from "node:fs/promises";

import { assertPropertyMatchesSiteOrigin, getSearchConsoleAccessToken, getSearchConsoleProperty } from "./auth.mjs";
import { checkLiveSiteHealth, getGscSitemapState } from "./check-site-health.mjs";
import { buildReportingWindows } from "./dates.mjs";
import { createGscClient } from "./gsc-client.mjs";
import { inspectUrls } from "./inspect-indexing.mjs";
import { pullCoreSearchAnalytics, pullQueriesForPage } from "./search-analytics.mjs";

const root = new URL("../../", import.meta.url);
const now = new Date();
const readConfig = async (name) => JSON.parse(await fs.readFile(new URL(name, root), "utf8"));
const [config, monitor] = await Promise.all([
  readConfig("seo-agent/config.json"),
  readConfig("seo-agent/monitor.json"),
]);
const origin = config.siteOrigin;
const siteFetch = (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(45_000) });
const safePath = (path) => new URL(path, origin).href;
const paths = [...new Set([
  ...monitor.inspectionPaths,
  ...Object.keys(monitor.release.links),
  ...Object.values(monitor.release.links).flat(),
  monitor.comparator,
])];
const windows = buildReportingWindows(now, {
  lagDays: config.reportingLagDays,
  currentWindowDays: config.currentWindowDays,
  shortWindowDays: config.shortWindowDays,
});

async function collect(read) {
  try {
    return { status: "ok", data: await read() };
  } catch (error) {
    return { status: "error", error: error.message };
  }
}

function attr(tag, name) {
  const match = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return match?.[1] ?? match?.[2] ?? match?.[3] ?? null;
}

async function inspectLivePage(path) {
  const url = safePath(path);
  const response = await siteFetch(url, {
    redirect: "manual",
    headers: { "user-agent": "safeimagetools-seo-control-room/1.0" },
  });
  const html = response.ok ? await response.text() : "";
  const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? "";
  const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? "";
  const canonical = (head.match(/<link\b[^>]*>/gi) ?? []).find((tag) =>
    attr(tag, "rel")?.toLowerCase().split(/\s+/).includes("canonical"));
  const hrefs = (main.match(/<a\b[^>]*>/gi) ?? []).map((tag) => attr(tag, "href"));
  return {
    url,
    status: response.status,
    location: response.headers.get("location"),
    canonical: canonical ? attr(canonical, "href") : null,
    robots: (head.match(/<meta\b[^>]*>/gi) ?? [])
      .filter((tag) => ["robots", "googlebot"].includes(attr(tag, "name")?.toLowerCase()))
      .map((tag) => attr(tag, "content")),
    xRobotsTag: response.headers.get("x-robots-tag"),
    mainPresent: Boolean(main),
    releaseLinks: (monitor.release.links[path] ?? []).map((target) => ({
      target,
      present: hrefs.includes(target) || hrefs.includes(safePath(target)),
    })),
  };
}

async function readGoogle() {
  const property = getSearchConsoleProperty();
  assertPropertyMatchesSiteOrigin(property, origin);
  const accessToken = await getSearchConsoleAccessToken({ fetchImpl: siteFetch });
  const client = createGscClient({ accessToken, property, fetchImpl: siteFetch });
  const [performance, sitemap, inspections, priorityQueries] = await Promise.all([
    collect(() => pullCoreSearchAnalytics(client, windows)),
    collect(() => getGscSitemapState(client)),
    collect(() => inspectUrls(client, monitor.inspectionPaths.map(safePath), { concurrency: config.inspectionConcurrency })),
    collect(async () => {
      const result = {};
      for (const path of paths) {
        const url = safePath(path);
        const [current, previous] = await Promise.all([
          collect(() => pullQueriesForPage(client, windows.current, url)),
          collect(() => pullQueriesForPage(client, windows.previous, url)),
        ]);
        result[path] = { current, previous };
      }
      return result;
    }),
  ]);
  return { property, performance, sitemap, inspections, priorityQueries };
}

async function readCrawlSEO() {
  const token = process.env.CRAWLSEO_API_KEY;
  if (!token) return { status: "unconfigured", error: "CRAWLSEO_API_KEY is missing." };
  return collect(async () => {
    async function get(path) {
      const response = await siteFetch(`${monitor.crawlseoOrigin}/api/v1${path}`, {
        headers: { authorization: `Bearer ${token}`, accept: "application/json" },
        redirect: "error",
      });
      if (!response.ok) throw new Error(`CrawlSEO ${path} returned HTTP ${response.status}.`);
      return response.json();
    }

    const { sites } = await get("/sites");
    const hostname = new URL(origin).hostname;
    const site = sites.find(({ domain }) => domain === hostname);
    if (!site) throw new Error(`CrawlSEO has no site for ${hostname}.`);
    const base = `/sites/${encodeURIComponent(site.id)}`;
    const { crawls } = await get(`${base}/crawls?limit=10`);
    const latest = crawls.find(({ status }) => status === "COMPLETED");
    const finished = latest ? Date.parse(latest.finishedAt) : NaN;
    return {
      domain: hostname,
      crawls,
      latestCompleted: latest ?? null,
      stale: !Number.isFinite(finished) || now.getTime() - finished > 8 * 86_400_000,
      issues: latest ? await collect(() => get(`${base}/crawls/${encodeURIComponent(latest.id)}/issues?limit=100`)) : null,
    };
  });
}

function cell(value) {
  return String(value ?? "—").replaceAll("|", "\\|").replace(/[\r\n]+/g, " ");
}

function render(report) {
  const { google, crawlseo, live } = report;
  const data = google.data;
  const performance = data?.performance.data;
  const summary = [
    "# SafeImageTools SEO evidence",
    "",
    `Generated ${report.generatedAt}. Release monitored since ${monitor.release.date} (PR #${monitor.release.pullRequest}).`,
    `Current Search Console window ${windows.current.startDate} through ${windows.current.endDate}. Previous window ${windows.previous.startDate} through ${windows.previous.endDate}.`,
    "",
    "## Source status",
    "",
    "- Live sitemap and robots: " + (live.inventory.error ?? (live.inventory.data.errors.join("; ") || "collected")),
    "- Google Search Console: " + (google.error ?? ([
      data.performance.error,
      data.inspections.error,
      data.sitemap.error ?? data.sitemap.data?.error,
    ].filter(Boolean).join("; ") || "authenticated. See URL-level results below.")),
    "- CrawlSEO: " + (crawlseo.error ?? (crawlseo.data.latestCompleted
      ? `latest completed crawl ${crawlseo.data.latestCompleted.finishedAt}, ${crawlseo.data.latestCompleted.pagesFound} pages, ${crawlseo.data.latestCompleted.issuesFound} findings${crawlseo.data.stale ? " (stale)" : ""}.`
      : "no completed crawl in the latest ten runs.")),
    ...(crawlseo.data?.issues?.error ? [`- CrawlSEO crawl details: ${crawlseo.data.issues.error}`] : []),
    ...(performance ? [
      `- Sitewide Google web totals: ${performance.summary.current.clicks} clicks / ${performance.summary.current.impressions} impressions in the current window, versus ${performance.summary.previous.clicks} / ${performance.summary.previous.impressions} in the previous window.`,
    ] : []),
    "",
    "## Priorities and comparator",
    "",
    "| URL | HTTP | Self canonical | XML sitemap | Google verdict | Last Google crawl | Google canonical | Current clicks / impressions | Previous clicks / impressions |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- |",
  ];
  const totals = (rows, url) => {
    const row = rows?.find(({ page }) => page === url);
    return row ? `${row.clicks} / ${row.impressions}` : rows ? "No row" : "Unavailable";
  };
  for (const path of paths) {
    const url = safePath(path);
    const page = live.pages[path].data;
    const inspection = data?.inspections.data?.find((row) => row.url === url);
    const sitemap = live.inventory.data?.sitemapXml;
    summary.push("| " + [
      path, page?.status ?? live.pages[path].error, page ? page.canonical === url : null,
      sitemap?.ok && sitemap.urls.length ? sitemap.urls.includes(url) : null,
      inspection?.error ?? inspection?.verdict, inspection?.lastCrawlTime, inspection?.googleCanonical,
      totals(performance?.pages.current, url), totals(performance?.pages.previous, url),
    ].map(cell).join(" | ") + " |");
  }
  summary.push("", "## Release links in server HTML", "");
  for (const [path, targets] of Object.entries(monitor.release.links)) {
    for (const target of targets) {
      const page = live.pages[path].data;
      const state = page?.mainPresent ? (page.releaseLinks.find((link) => link.target === target)?.present ? "present" : "missing") : "unverified";
      summary.push(`- ${path} → ${target} · ${state}`);
    }
  }
  summary.push("", "The JSON artifact contains the source-level records, sitewide totals, and query rows. A missing row is shown separately from zero.", "");
  return summary.join("\n");
}

const [inventory, pageResults, google, crawlseo] = await Promise.all([
  collect(() => checkLiveSiteHealth({ siteOrigin: origin, fetchImpl: siteFetch })),
  Promise.all(paths.map(async (path) => [path, await collect(() => inspectLivePage(path))])),
  collect(readGoogle),
  readCrawlSEO(),
]);
const report = {
  schemaVersion: 1,
  generatedAt: now.toISOString(),
  origin,
  windows,
  monitor,
  live: { inventory, pages: Object.fromEntries(pageResults) },
  google,
  crawlseo,
};
const output = new URL(".seo-output/", root);
await fs.mkdir(output, { recursive: true });
await Promise.all([
  fs.writeFile(new URL("seo-evidence.json", output), JSON.stringify(report, null, 2) + "\n"),
  fs.writeFile(new URL("seo-evidence.md", output), render(report)),
]);
console.log("SEO evidence saved to .seo-output.");
const gsc = google.data;
const queriesIncomplete = Object.values(gsc?.priorityQueries.data ?? {}).some(
  ({ current, previous }) => current.status !== "ok" || previous.status !== "ok",
);
if (!gsc || gsc.performance.status !== "ok" || !gsc.sitemap.data?.ok ||
    gsc.inspections.status !== "ok" || gsc.inspections.data.some((row) => row.error) ||
    gsc.priorityQueries.status !== "ok" || queriesIncomplete ||
    crawlseo.status !== "ok" || crawlseo.data.issues?.status === "error" ||
    inventory.status !== "ok" || inventory.data.errors.length ||
    pageResults.some(([, result]) => result.status !== "ok")) {
  console.error("One or more sources were incomplete. See the evidence artifact for details.");
  process.exitCode = 1;
}
