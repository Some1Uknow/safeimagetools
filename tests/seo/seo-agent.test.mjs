import assert from "node:assert/strict";
import test from "node:test";

import { buildCandidates } from "../../scripts/seo/candidates.mjs";
import {
  compareSitemapInventories,
  parseTextSitemap,
  parseXmlSitemap,
} from "../../scripts/seo/check-site-health.mjs";
import { buildReportingWindows } from "../../scripts/seo/dates.mjs";
import { getCooldown, parseExperimentLog } from "../../scripts/seo/experiments.mjs";
import { normalizeInspection } from "../../scripts/seo/inspect-indexing.mjs";
import { renderMarkdown } from "../../scripts/seo/render-report.mjs";

const config = {
  siteOrigin: "https://safeimagetools.com",
  candidateMinImpressions: 10,
  recentChangeCooldownDays: 21,
  maxCandidates: 5,
  excludedOptimizationPaths: ["/about"],
};

test("builds non-overlapping 28-day and 7-day windows with reporting lag", () => {
  const windows = buildReportingWindows(new Date("2026-09-29T12:00:00Z"), {
    lagDays: 3,
    currentWindowDays: 28,
    shortWindowDays: 7,
  });

  assert.equal(windows.dataThrough, "2026-09-26");
  assert.deepEqual(windows.current, {
    startDate: "2026-08-30",
    endDate: "2026-09-26",
  });
  assert.deepEqual(windows.previous, {
    startDate: "2026-08-02",
    endDate: "2026-08-29",
  });
  assert.deepEqual(windows.shortCurrent, {
    startDate: "2026-09-20",
    endDate: "2026-09-26",
  });
  assert.deepEqual(windows.shortPrevious, {
    startDate: "2026-09-13",
    endDate: "2026-09-19",
  });
});

test("parses XML and text sitemaps and detects inventory problems", () => {
  const xmlUrls = parseXmlSitemap(`<?xml version="1.0"?><urlset>
    <url><loc>https://safeimagetools.com/</loc></url>
    <url><loc>https://safeimagetools.com/invert-image</loc></url>
  </urlset>`);
  const textUrls = parseTextSitemap(
    "https://safeimagetools.com/\nhttps://safeimagetools.com/invert-image\n",
  );
  const comparison = compareSitemapInventories(
    xmlUrls,
    textUrls,
    "https://safeimagetools.com",
  );

  assert.equal(comparison.inventoriesMatch, true);
  assert.deepEqual(comparison.wrongOrigin, []);
  assert.deepEqual(comparison.duplicateXml, []);
});

test("flags duplicate text sitemap URLs as an inventory problem", () => {
  const comparison = compareSitemapInventories(
    ["https://safeimagetools.com/"],
    ["https://safeimagetools.com/", "https://safeimagetools.com/"],
    "https://safeimagetools.com",
  );

  assert.equal(comparison.inventoriesMatch, false);
  assert.deepEqual(comparison.duplicateText, ["https://safeimagetools.com/"]);
});

test("experiment parser reports malformed JSON with a line number", () => {
  assert.throws(
    () =>
      parseExperimentLog(
        '{"event":"started","id":"one","page":"/a","mergedAt":"2026-09-01"}\nnot-json',
      ),
    /line 2/,
  );
});

test("experiment parser rejects duplicate started ids and cooldown is deterministic", () => {
  const events = parseExperimentLog(
    '{"event":"started","id":"one","page":"/invert-image","mergedAt":"2026-09-20"}\n',
  );

  const cooldown = getCooldown("/invert-image", events, {
    now: new Date("2026-09-29T00:00:00Z"),
    cooldownDays: 21,
  });

  assert.equal(cooldown.blocked, true);
  assert.equal(cooldown.ageDays, 9);
  assert.equal(cooldown.remainingDays, 12);

  assert.throws(
    () =>
      parseExperimentLog(
        '{"event":"started","id":"one","page":"/a","mergedAt":"2026-09-01"}\n' +
          '{"event":"started","id":"one","page":"/b","mergedAt":"2026-09-02"}',
      ),
    /Duplicate/,
  );
});

test("candidate engine excludes low-data noise and blocks recent experiments", () => {
  const experiments = parseExperimentLog(
    '{"event":"started","id":"recent","page":"/invert-image","mergedAt":"2026-09-20"}\n',
  );

  const candidates = buildCandidates({
    currentPages: [
      {
        page: "https://safeimagetools.com/invert-image",
        clicks: 2,
        impressions: 60,
        ctr: 0.033,
        position: 18,
      },
      {
        page: "https://safeimagetools.com/noise",
        clicks: 0,
        impressions: 3,
        ctr: 0,
        position: 22,
      },
    ],
    previousPages: [
      {
        page: "https://safeimagetools.com/invert-image",
        clicks: 1,
        impressions: 20,
        ctr: 0.05,
        position: 33,
      },
    ],
    experiments,
    config,
    now: new Date("2026-09-29T00:00:00Z"),
  });

  assert.equal(candidates.length, 1);
  assert.equal(candidates[0].path, "/invert-image");
  assert.equal(candidates[0].cooldown.blocked, true);
  assert.ok(candidates[0].flags.includes("near-visibility"));
  assert.ok(candidates[0].flags.includes("growing"));
});

test("candidate engine finds newly visible pages without inventing a winner", () => {
  const candidates = buildCandidates({
    currentPages: [
      {
        page: "https://safeimagetools.com/square-image",
        clicks: 0,
        impressions: 14,
        ctr: 0,
        position: 41,
      },
    ],
    previousPages: [],
    experiments: [],
    config,
    now: new Date("2026-09-29T00:00:00Z"),
  });

  assert.equal(candidates.length, 1);
  assert.deepEqual(candidates[0].flags, ["newly-visible"]);
  assert.equal(candidates[0].eligibleForOptimization, true);
});

test("excludes configured path sections from the candidate shortlist", () => {
  const candidates = buildCandidates({
    currentPages: [
      {
        page: "https://safeimagetools.com/guides/crop-vs-resize",
        clicks: 1,
        impressions: 20,
        ctr: 0.05,
        position: 20,
      },
    ],
    previousPages: [],
    experiments: [],
    config: {
      ...config,
      excludedOptimizationPaths: ["/guides"],
    },
  });

  assert.deepEqual(candidates, []);
});

test("normalizes URL Inspection output", () => {
  const normalized = normalizeInspection(
    "https://safeimagetools.com/invert-image",
    {
      inspectionResult: {
        indexStatusResult: {
          verdict: "PASS",
          coverageState: "Submitted and indexed",
          indexingState: "INDEXING_ALLOWED",
          pageFetchState: "SUCCESSFUL",
          robotsTxtState: "ALLOWED",
          googleCanonical: "https://safeimagetools.com/invert-image",
          userCanonical: "https://safeimagetools.com/invert-image",
        },
      },
    },
  );

  assert.equal(normalized.verdict, "PASS");
  assert.equal(normalized.pageFetchState, "SUCCESSFUL");
});

test("renders a deterministic report with manual-review warning", () => {
  const report = {
    generatedAt: "2026-09-29T00:00:00.000Z",
    dataThrough: "2026-09-26",
    search: {
      summary: {
        current: { impressions: 581, clicks: 8, ctr: 0.0138, position: 34 },
        previous: { impressions: 467, clicks: 8, ctr: 0.0171, position: 35 },
        shortCurrent: { impressions: 100, clicks: 1, ctr: 0.01, position: 30 },
        shortPrevious: { impressions: 90, clicks: 2, ctr: 0.022, position: 31 },
      },
    },
    liveHealth: {
      robots: { status: 200, mentionsSitemap: true },
      sitemapXml: { status: 200, urls: ["https://safeimagetools.com/"] },
      sitemapText: { status: 200, urls: ["https://safeimagetools.com/"] },
      comparison: {
        inventoriesMatch: true,
        wrongOrigin: [],
        duplicateXml: [],
      },
    },
    gscSitemaps: { ok: true, sitemaps: [] },
    inspections: [
      {
        url: "https://safeimagetools.com/",
        verdict: "PASS",
        coverageState: "Submitted and indexed",
        lastCrawlTime: null,
        error: null,
      },
    ],
    inspectionSummary: {
      total: 1,
      successful: 1,
      indexed: 1,
      notIndexed: 0,
      failed: 0,
    },
    candidates: [],
    emergingQueries: [],
    experiments: [],
  };
  const markdown = renderMarkdown(report);

  assert.match(markdown, /581/);
  assert.match(markdown, /heuristic candidates/i);
  assert.match(markdown, /live SERP/i);

  report.liveHealth.comparison = null;
  const unavailable = renderMarkdown(report);
  assert.match(unavailable, /XML\/TXT inventories match: unavailable/);
  assert.match(unavailable, /wrong-origin URLs: n\/a/);
  assert.match(unavailable, /duplicate TXT URLs: n\/a/);
});

test("reporting rejects a different-domain property before querying Search Console", async () => {
  const { assertPropertyMatchesSiteOrigin } = await import("../../scripts/seo/auth.mjs");
  for (const property of ["sc-domain:safeimagetools.com", "https://safeimagetools.com/"]) assert.doesNotThrow(() => assertPropertyMatchesSiteOrigin(property, "https://safeimagetools.com"));
  for (const property of ["sc-domain:iloveimg.fun", "https://www.iloveimg.fun/", "https://safeimagetools.com/other", "sc-domain:imagetools.com", "invalid"]) assert.throws(() => assertPropertyMatchesSiteOrigin(property, "https://safeimagetools.com"), /does not cover/);
});

test("a release protects every affected page from launch until the end of its window", () => {
  const event = { event: "started", id: "release", pages: ["/a", "/fr/a"], mergedAt: "2026-12-15", launchedAt: "2026-12-16", cooldownDays: 28 };
  const events = parseExperimentLog(JSON.stringify(event));
  const now = new Date("2027-01-12T23:00:00Z");
  for (const page of event.pages) {
    assert.equal(getCooldown(page, events, { now }).remainingDays, 1);
    assert.equal(getCooldown(page, events, { now: new Date("2027-01-13T00:00:00Z") }).blocked, false);
  }
  assert.equal(getCooldown("/b", events, { now }).blocked, false);
  for (const pages of [[], "bad", [false], [""]]) {
    assert.throws(() => parseExperimentLog(JSON.stringify({ ...event, pages })), /page or pages/);
  }
});
