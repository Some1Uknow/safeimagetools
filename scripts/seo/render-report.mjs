import { summarizeInspections } from "./inspect-indexing.mjs";

function percent(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(value)) return "n/a";
  return `${(value * 100).toFixed(digits)}%`;
}

function number(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(value)) return "n/a";
  return Number(value).toLocaleString("en-US", {
    maximumFractionDigits: digits,
  });
}

function metricChange(current, previous) {
  if (!previous) return current ? "new" : "0%";
  return percent((current - previous) / previous);
}

function sitemapLine(item) {
  if (!item) return "No sitemap entry returned by Search Console.";
  const state = item.isPending ? "pending" : "not pending";
  return `${item.path} — ${state}; last downloaded: ${item.lastDownloaded || "none"}; errors: ${item.errors}; warnings: ${item.warnings}`;
}

function inspectionLabel(item) {
  if (item.error) return `ERROR — ${item.error}`;
  return `${item.coverageState || item.verdict || "unknown"}${item.lastCrawlTime ? `; last crawl ${item.lastCrawlTime}` : ""}`;
}

export function buildReportData({
  windows,
  search,
  liveHealth,
  gscSitemaps,
  inspections,
  candidates,
  emergingQueries,
  experiments,
}) {
  return {
    generatedAt: windows.generatedAt,
    dataThrough: windows.dataThrough,
    windows,
    search,
    liveHealth,
    gscSitemaps,
    inspections,
    inspectionSummary: summarizeInspections(inspections),
    candidates,
    emergingQueries,
    experiments,
  };
}

export function renderMarkdown(report) {
  const s = report.search.summary;
  const inspection = report.inspectionSummary;
  const live = report.liveHealth;
  const sitemapComparison = live.comparison;
  const comparisonStatus = sitemapComparison
    ? sitemapComparison.inventoriesMatch
      ? "yes"
      : "no"
    : "unavailable";
  const comparisonCount = (key) =>
    sitemapComparison?.[key]?.length ?? "n/a";

  const lines = [
    `# SEO Control Room — ${report.generatedAt.slice(0, 10)}`,
    "",
    `Search Console data through: **${report.dataThrough}**`,
    ...(report.source ? ["", `Source: **${report.source}** · Site: ${report.siteOrigin}`] : []),
    "",
    "## Site performance",
    "",
    "| Metric | Current 28d | Previous 28d | Change |",
    "| --- | ---: | ---: | ---: |",
    `| Impressions | ${number(s.current.impressions, 0)} | ${number(s.previous.impressions, 0)} | ${metricChange(s.current.impressions, s.previous.impressions)} |`,
    `| Clicks | ${number(s.current.clicks, 0)} | ${number(s.previous.clicks, 0)} | ${metricChange(s.current.clicks, s.previous.clicks)} |`,
    `| CTR | ${percent(s.current.ctr)} | ${percent(s.previous.ctr)} | — |`,
    `| Average position | ${number(s.current.position)} | ${number(s.previous.position)} | — |`,
    "",
    `Short window: ${number(s.shortCurrent.impressions, 0)} impressions / ${number(s.shortCurrent.clicks, 0)} clicks in the latest 7d vs ${number(s.shortPrevious.impressions, 0)} / ${number(s.shortPrevious.clicks, 0)} in the previous 7d.`,
    "",
    "## Crawl and sitemap health",
    "",
    `- robots.txt: HTTP ${live.robots.status}${live.robots.mentionsSitemap ? "; points to sitemap.xml" : "; sitemap.xml reference not found"}`,
    `- sitemap.xml: HTTP ${live.sitemapXml.status}; ${live.sitemapXml.urls.length} URLs`,
    `- sitemap.txt: HTTP ${live.sitemapText.status}; ${live.sitemapText.urls.length} URLs`,
    `- XML/TXT inventories match: ${comparisonStatus}`,
    `- wrong-origin URLs: ${comparisonCount("wrongOrigin")}`,
    `- duplicate XML URLs: ${comparisonCount("duplicateXml")}`,
    `- duplicate TXT URLs: ${comparisonCount("duplicateText")}`,
    "",
    "### Search Console sitemap state",
    "",
  ];

  if (!report.gscSitemaps.ok) {
    lines.push(`Search Console sitemap API failed: ${report.gscSitemaps.error}`);
  } else if (!report.gscSitemaps.sitemaps.length) {
    lines.push("Search Console returned no submitted sitemaps.");
  } else {
    for (const sitemap of report.gscSitemaps.sitemaps) lines.push(`- ${sitemapLine(sitemap)}`);
  }

  lines.push(
    "",
    "## Indexing",
    "",
    `Inspected: ${inspection.total}; successful: ${inspection.successful}; indexed/pass: ${inspection.indexed}; not indexed: ${inspection.notIndexed}; inspection failures: ${inspection.failed}.`,
    "",
  );

  const attention = report.inspections.filter(
    (item) => item.error || item.verdict !== "PASS",
  );

  if (attention.length) {
    lines.push("URLs needing attention:");
    for (const item of attention.slice(0, 20)) {
      let path = item.url;
      try {
        path = new URL(item.url).pathname;
      } catch {
        // Keep the raw URL if parsing fails.
      }
      lines.push(`- \`${path}\`: ${inspectionLabel(item)}`);
    }
    lines.push("");
  } else {
    lines.push("No inspected sitemap URL needs indexing attention.", "");
  }

  lines.push(
    "## Existing-page candidates requiring SERP review",
    "",
    "> These are heuristic candidates, not automatic SEO recommendations. Inspect the live SERP and page intent before changing anything.",
    "",
  );

  if (!report.candidates.length) {
    lines.push("No page passed the current candidate filters.", "");
  } else {
    for (const [index, candidate] of report.candidates.entries()) {
      lines.push(
        `### ${index + 1}. \`${candidate.path}\``,
        "",
        `- Flags: ${candidate.flags.join(", ")}`,
        `- Current 28d: ${number(candidate.current.impressions, 0)} impressions, ${number(candidate.current.clicks, 0)} clicks, ${percent(candidate.current.ctr)} CTR, position ${number(candidate.current.position)}`,
        `- Previous 28d: ${number(candidate.previous.impressions, 0)} impressions, ${number(candidate.previous.clicks, 0)} clicks, position ${number(candidate.previous.position)}`,
        candidate.cooldown.blocked
          ? `- Optimization cooldown: **blocked**; changed ${candidate.cooldown.ageDays} days ago, ${candidate.cooldown.remainingDays} days remaining`
          : "- Optimization cooldown: clear",
      );

      if (candidate.queries?.length) {
        lines.push("- Page queries:");
        for (const query of candidate.queries.slice(0, 5)) {
          lines.push(
            `  - ${query.query} — ${number(query.impressions, 0)} impressions, position ${number(query.position)}`,
          );
        }
      } else if (candidate.queryError) {
        lines.push(`- Page-query lookup failed: ${candidate.queryError}`);
      }
      lines.push("");
    }
  }

  lines.push(
    "## Emerging search language",
    "",
    "> Research inputs only. A query variation is not a reason to create a new URL.",
    "",
  );

  if (!report.emergingQueries.length) {
    lines.push("No query passed the emerging-query display threshold.", "");
  } else {
    for (const query of report.emergingQueries) {
      lines.push(
        `- ${query.query} — ${number(query.impressions, 0)} impressions, ${number(query.clicks, 0)} clicks, position ${number(query.position)}`,
      );
    }
    lines.push("");
  }

  lines.push("## Recent SEO experiments", "");

  const started = report.experiments.filter((event) => event.event === "started");
  if (!started.length) {
    lines.push("No experiments recorded.", "");
  } else {
    for (const event of started.slice(-10).reverse()) {
      lines.push(
        `- \`${event.page}\` — ${event.id}; merged ${event.mergedAt}; PR #${event.pr || "n/a"}; ${event.hypothesis || "no hypothesis recorded"}`,
      );
    }
    lines.push("");
  }

  lines.push(
    "## Manual next step",
    "",
    "Review the strongest eligible candidate against the live SERP and current competitors. Choose KEEP, FIX, or DROP. No page should be modified from this report alone.",
    "",
  );

  return `${lines.join("\n")}\n`;
}
