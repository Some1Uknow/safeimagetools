import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { getSearchConsoleAccessToken, getSearchConsoleProperty, assertPropertyMatchesSiteOrigin } from "./auth.mjs";
import { buildCandidates, getEmergingQueries } from "./candidates.mjs";
import {
  checkLiveSiteHealth,
  compareSitemapInventories,
  getGscSitemapState,
  parseTextSitemap,
  parseXmlSitemap,
} from "./check-site-health.mjs";
import { buildReportingWindows } from "./dates.mjs";
import { readExperimentLog } from "./experiments.mjs";
import { createGscClient } from "./gsc-client.mjs";
import { inspectUrls } from "./inspect-indexing.mjs";
import { buildReportData, renderMarkdown } from "./render-report.mjs";
import { pullCoreSearchAnalytics, pullQueriesForPage } from "./search-analytics.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const outputDir = path.join(repoRoot, ".seo-output");
const fixtureDir = path.join(repoRoot, "tests/seo/fixtures");

async function readJson(file) {
  return JSON.parse(await fs.readFile(file, "utf8"));
}

async function loadConfig() {
  return readJson(path.join(repoRoot, "seo-agent/config.json"));
}

function stripFixturePage(row) {
  return {
    query: row.query,
    clicks: row.clicks,
    impressions: row.impressions,
    ctr: row.ctr,
    position: row.position,
  };
}

async function loadFixtureRun(windows, config, experiments) {
  const [
    currentSummary,
    previousSummary,
    shortCurrentSummary,
    shortPreviousSummary,
    currentPages,
    previousPages,
    currentQueries,
    inspections,
    gscSitemaps,
    sitemapXml,
    sitemapText,
  ] = await Promise.all([
    readJson(path.join(fixtureDir, "summary-current.json")),
    readJson(path.join(fixtureDir, "summary-previous.json")),
    readJson(path.join(fixtureDir, "summary-short-current.json")),
    readJson(path.join(fixtureDir, "summary-short-previous.json")),
    readJson(path.join(fixtureDir, "pages-current.json")),
    readJson(path.join(fixtureDir, "pages-previous.json")),
    readJson(path.join(fixtureDir, "queries.json")),
    readJson(path.join(fixtureDir, "inspections.json")),
    readJson(path.join(fixtureDir, "sitemap-gsc.json")),
    fs.readFile(path.join(fixtureDir, "sitemap.xml"), "utf8"),
    fs.readFile(path.join(fixtureDir, "sitemap.txt"), "utf8"),
  ]);

  const search = {
    summary: {
      current: currentSummary,
      previous: previousSummary,
      shortCurrent: shortCurrentSummary,
      shortPrevious: shortPreviousSummary,
    },
    pages: { current: currentPages, previous: previousPages },
    queries: currentQueries.map(stripFixturePage),
  };

  const xmlUrls = parseXmlSitemap(sitemapXml);
  const textUrls = parseTextSitemap(sitemapText);
  const liveHealth = {
    robots: { status: 200, ok: true, mentionsSitemap: true },
    sitemapXml: {
      status: 200,
      ok: true,
      contentType: "application/xml",
      urls: xmlUrls,
    },
    sitemapText: {
      status: 200,
      ok: true,
      contentType: "text/plain",
      urls: textUrls,
    },
    comparison: compareSitemapInventories(xmlUrls, textUrls, new URL(xmlUrls[0]).origin),
    errors: [],
  };

  const candidates = buildCandidates({
    currentPages: search.pages.current,
    previousPages: search.pages.previous,
    experiments,
    config,
    now: new Date(windows.generatedAt),
  });

  for (const candidate of candidates) {
    candidate.queries = currentQueries
      .filter((query) => query.page === candidate.page)
      .map(stripFixturePage);
  }

  return {
    search,
    liveHealth,
    gscSitemaps,
    inspections,
    candidates,
    emergingQueries: getEmergingQueries(search.queries, { minImpressions: 3 }),
  };
}

async function loadLiveRun(windows, config, experiments) {
  const property = getSearchConsoleProperty();
  assertPropertyMatchesSiteOrigin(property, config.siteOrigin);
  const accessToken = await getSearchConsoleAccessToken();
  const client = createGscClient({ accessToken, property });

  let search;
  try {
    search = await pullCoreSearchAnalytics(client, windows);
  } catch (error) {
    throw new Error(`Search Analytics is required for the weekly report: ${error.message}`);
  }

  const [liveHealth, gscSitemaps] = await Promise.all([
    checkLiveSiteHealth({ siteOrigin: config.siteOrigin }),
    getGscSitemapState(client),
  ]);

  if (!liveHealth.sitemapXml.urls.length) {
    throw new Error("Live sitemap.xml did not yield any URLs; indexing inspection was not attempted.");
  }

  const inspections = await inspectUrls(client, liveHealth.sitemapXml.urls, {
    concurrency: config.inspectionConcurrency,
  });

  const candidates = buildCandidates({
    currentPages: search.pages.current,
    previousPages: search.pages.previous,
    experiments,
    config,
    now: new Date(windows.generatedAt),
  });

  for (const candidate of candidates) {
    try {
      candidate.queries = await pullQueriesForPage(
        client,
        windows.current,
        new URL(candidate.path, config.siteOrigin).href,
      );
    } catch (error) {
      candidate.queryError = error.message;
      candidate.queries = [];
    }
  }

  return {
    search,
    liveHealth,
    gscSitemaps,
    inspections,
    candidates,
    emergingQueries: getEmergingQueries(search.queries, { minImpressions: 3 }),
  };
}

async function main() {
  const config = await loadConfig();
  const experiments = await readExperimentLog(
    path.join(repoRoot, "seo-agent/experiments.jsonl"),
  );
  const windows = buildReportingWindows(new Date(), {
    lagDays: config.reportingLagDays,
    currentWindowDays: config.currentWindowDays,
    shortWindowDays: config.shortWindowDays,
  });

  const useFixtures = process.env.SEO_USE_FIXTURES === "1";
  const data = useFixtures
    ? await loadFixtureRun(windows, config, experiments)
    : await loadLiveRun(windows, config, experiments);

  const report = buildReportData({
    windows,
    ...data,
    experiments,
  });
  report.source = useFixtures ? "historical fixtures" : "live Search Console";
  report.siteOrigin = useFixtures ? new URL(data.liveHealth.sitemapXml.urls[0]).origin : config.siteOrigin;
  const markdown = renderMarkdown(report);

  await fs.mkdir(outputDir, { recursive: true });
  await Promise.all([
    fs.writeFile(
      path.join(outputDir, "seo-report.json"),
      `${JSON.stringify(report, null, 2)}\n`,
    ),
    fs.writeFile(path.join(outputDir, "seo-report.md"), markdown),
  ]);

  console.log(
    `SEO Control Room report generated from ${useFixtures ? "fixtures" : "live Search Console data"} through ${windows.dataThrough}.`,
  );
}

main().catch((error) => {
  console.error(`SEO Control Room failed: ${error.message}`);
  process.exitCode = 1;
});
