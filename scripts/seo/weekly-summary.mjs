import { inspectUrls } from "./inspect-indexing.mjs";
import { pathToFileURL } from "node:url";
import {
  getSearchConsoleAccessToken,
  getSearchConsoleProperty,
  assertPropertyMatchesSiteOrigin,
} from "./auth.mjs";
import { createGscClient } from "./gsc-client.mjs";

async function collect() {
  const now = Date.now();
  const day = (n) => new Date(now - 86400000 * n).toISOString().slice(0, 10);
  const data = { end: day(4) };
  const site = "https://safeimagetools.com";
  const property = getSearchConsoleProperty();
  assertPropertyMatchesSiteOrigin(property, site);
  const api = createGscClient({
    property,
    accessToken: await getSearchConsoleAccessToken(),
  });
  const xml = await fetch(site + "/sitemap.xml");
  if (!xml.ok) throw Error("Missing sitemap");
  const urls = [...(await xml.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    (m) => m[1],
  );
  if (
    !urls.length ||
    urls.length > 1500 ||
    urls.some((u) => new URL(u).origin !== site)
  )
    throw Error("Check sitemap");
  for (const [key, dimensions] of Object.entries({
    current: ["page"],
    prior: ["page"],
    queries: ["query"],
    prevqueries: ["query"],
    pairs: ["page", "query"],
    countries: ["country"],
    total: [],
    previousTotal: [],
  })) {
    const offset = /^pr/.test(key) ? 28 : 0;
    const rows = [];
    for (let startRow = 0; ; startRow += 25000) {
      const result = await api.searchAnalytics({
        dimensions,
        startDate: day(offset + 31),
        endDate: day(offset + 4),
        type: "web",
        dataState: "final",
        rowLimit: 25000,
        startRow,
      });
      for (const { keys, ...metrics } of result.rows || [])
        rows.push({
          ...metrics,
          ...Object.fromEntries(dimensions.map((d, i) => [d, keys[i]])),
        });
      if ((result.rows?.length || 0) < 25000) break;
    }
    data[key] = rows;
  }
  const inspections = await inspectUrls(api, urls, { concurrency: 2 });
  data.inspection = inspections.map(
    ({ url, verdict, coverageState, error }) => ({
      url,
      index_verdict: verdict,
      coverage_state: coverageState,
      failed: Boolean(error),
    }),
  );
  return data;
}

// Keep individual queries and inspection details in memory only.
export function summarize(data) {
  const { current, prior, queries, end } = data;
  const prev = new Set(data.prevqueries.map((r) => r.query));
  const sum = (rows) => ({
    clicks: rows.reduce((a, r) => a + r.clicks, 0),
    impressions: rows.reduce((a, r) => a + r.impressions, 0),
  });
  const group = (rows, fn) =>
    Object.fromEntries(
      Object.entries(Object.groupBy(rows, fn)).map(([k, g]) => [k, sum(g)]),
    );
  const topics = {
    pdf: /pdf/,
    forms: /signature|passport|form-|[/-]form$|application|pixels-kb/,
    compress: /compress|reduce|kb|mb/,
    resize: /resize|crop|dimension/,
    compose: /combine|merge|stitch|collage/,
    privacy: /metadata|exif|redact|privacy/,
    convert: /to-|convert/,
    editing: /background|blur|watermark|filter/,
  };
  const topic = (p) =>
    Object.keys(topics).find((k) => topics[k].test(new URL(p).pathname)) ||
    "other";
  const pages = data.inspection.map((r) => {
    const a = current.find((p) => p.page === r.url),
      b = prior.find((p) => p.page === r.url);
    const rank = a?.position;
    return {
      ...r,
      topic: topic(r.url),
      language: /^\/fr(?:\/|$)/.test(new URL(r.url).pathname) ? "fr" : "en",
      clicks: a?.clicks ?? 0,
      impressions: a?.impressions ?? 0,
      position: rank ?? null,
      band: rank ? ([3, 10, 20, 50].find((n) => rank <= n) ?? ">50") : "absent",
      previousImpressions: b?.impressions ?? 0,
      declining: (b?.impressions ?? 0) > (a?.impressions ?? 0),
    };
  });

  const nonBrand = queries.filter(
    (q) => !/safe[\s.-]*image[\s.-]*tools?|iluvimg/i.test(q.query),
  );
  const summary = {
    end,
    days: 28,
    total: data.total[0],
    previous: data.previousTotal[0],
    visibleNonBrand: sum(nonBrand),
    queryCount: queries.length,
    top: Object.fromEntries(
      [3, 10, 20, 50].map((n) => [
        n,
        queries.filter((q) => q.position <= n).length,
      ]),
    ),
    newVisible: queries.filter((q) => !prev.has(q.query)).length,
    clicked: pages.filter((p) => p.clicks).length,
    coverage: Object.entries(
      Object.groupBy(pages, (p) => p.coverage_state),
    ).map(([k, g]) => [k, g.length]),
    indexed: pages.filter((p) => p.index_verdict === "PASS").length,
    bands: Object.entries(Object.groupBy(pages, (p) => p.band)).map(
      ([k, g]) => [k, g.length],
    ),
    noClicks: pages.filter((p) => p.impressions && !p.clicks).length,
    declines: pages.filter((p) => p.declining).length,
    topic: group(pages, (p) => p.topic),
    language: group(pages, (p) => p.language),
    overlaps: Object.entries(Object.groupBy(data.pairs, (r) => r.query)).filter(
      ([, g]) => g.length > 1,
    ).length,
    countries: group(data.countries, (r) => r.country),
    failedInspections: pages.filter((p) => p.failed).length,
    sitemapPages: pages.length,
  };
  return summary;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const summary = summarize(await collect());
  console.log(JSON.stringify(summary, null, 2));
  if (summary.failedInspections || !summary.total || !summary.previous)
    process.exitCode = 1;
}
