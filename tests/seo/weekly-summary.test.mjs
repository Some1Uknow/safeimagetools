import test from "node:test";
import assert from "node:assert/strict";
import { summarize } from "../../scripts/seo/weekly-summary.mjs";

test("Weekly aggregates handle French root and forms without leaking query rows", () => {
  const url = "https://safeimagetools.com/fr";
  const page = url + "/guides/how-to-resize-photo-for-a-form";
  const metrics = { clicks: 1, impressions: 8, position: 7 };
  const report = summarize({
    current: [
      { page: url, ...metrics },
      { page, ...metrics },
    ],
    prior: [],
    queries: [
      { query: "private term", ...metrics },
      { query: "safe image tools", ...metrics },
    ],
    prevqueries: [],
    pairs: [],
    countries: [],
    inspection: [
      { url, index_verdict: "PASS" },
      { url: page, failed: true },
    ],
    total: [metrics],
    previousTotal: [metrics],
  });
  assert.equal(report.language.fr.impressions, 16);
  assert.equal(report.topic.forms.impressions, 8);
  assert.equal(report.visibleNonBrand.clicks, 1);
  assert.equal(report.indexed, 1);
  assert.equal(report.failedInspections, 1);
  assert.equal(report.newVisible, 2);
  assert.ok(!JSON.stringify(report).includes("private term"));
});
