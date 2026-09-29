import { getCooldown } from "./experiments.mjs";

export function normalizePagePath(page, siteOrigin) {
  try {
    const url = new URL(page, siteOrigin);
    if (url.origin !== siteOrigin) return page;
    return url.pathname || "/";
  } catch {
    return page;
  }
}

function pageMap(rows, siteOrigin) {
  return new Map(
    rows.map((row) => [normalizePagePath(row.page, siteOrigin), row]),
  );
}

function normalizeExcludedPath(path) {
  if (path === "/") return "/";
  return path.replace(/\/+$/, "") || "/";
}

function isExcludedPath(path, excludedPaths) {
  return excludedPaths.some((excludedPath) => {
    const normalized = normalizeExcludedPath(excludedPath);
    return normalized === "/"
      ? path === "/"
      : path === normalized || path.startsWith(`${normalized}/`);
  });
}

function pctChange(current, previous) {
  if (previous === 0) return current > 0 ? null : 0;
  return (current - previous) / previous;
}

function scoreFlags(flags) {
  const weights = {
    "near-visibility": 3,
    growing: 2,
    "ctr-review": 2,
    "newly-visible": 2,
    declining: 1,
  };
  return flags.reduce((sum, flag) => sum + (weights[flag] || 0), 0);
}

export function buildCandidates({
  currentPages,
  previousPages,
  experiments,
  config,
  now = new Date(),
}) {
  const siteOrigin = config.siteOrigin;
  const minImpressions = Number(config.candidateMinImpressions || 10);
  const previous = pageMap(previousPages, siteOrigin);
  const excluded = config.excludedOptimizationPaths || [];

  const candidates = [];

  for (const row of currentPages) {
    const path = normalizePagePath(row.page, siteOrigin);
    if (!path.startsWith("/") || isExcludedPath(path, excluded)) continue;

    const prior = previous.get(path) || {
      clicks: 0,
      impressions: 0,
      ctr: 0,
      position: 0,
    };

    const flags = [];

    if (
      row.impressions >= minImpressions &&
      row.position >= 8 &&
      row.position <= 30
    ) {
      flags.push("near-visibility");
    }

    const impressionDelta = row.impressions - prior.impressions;
    const impressionGrowth = pctChange(row.impressions, prior.impressions);

    if (
      row.impressions >= minImpressions &&
      prior.impressions > 0 &&
      impressionDelta >= Math.max(5, Math.ceil(minImpressions / 2)) &&
      impressionGrowth !== null &&
      impressionGrowth >= 0.5
    ) {
      flags.push("growing");
    }

    if (
      prior.impressions === 0 &&
      row.impressions >= minImpressions
    ) {
      flags.push("newly-visible");
    }

    if (
      row.impressions >= minImpressions * 2 &&
      row.position <= 15 &&
      row.ctr < 0.02
    ) {
      flags.push("ctr-review");
    }

    if (
      prior.impressions >= minImpressions * 2 &&
      row.impressions <= prior.impressions * 0.6
    ) {
      flags.push("declining");
    }

    if (!flags.length) continue;

    const cooldown = getCooldown(path, experiments, {
      now,
      cooldownDays: Number(config.recentChangeCooldownDays || 21),
    });

    candidates.push({
      path,
      page: row.page,
      current: row,
      previous: prior,
      flags,
      score: scoreFlags(flags),
      impressionChange: impressionGrowth,
      cooldown,
      eligibleForOptimization: !cooldown.blocked,
      queries: [],
    });
  }

  candidates.sort(
    (a, b) =>
      Number(b.eligibleForOptimization) - Number(a.eligibleForOptimization) ||
      b.score - a.score ||
      b.current.impressions - a.current.impressions,
  );

  return candidates.slice(0, Number(config.maxCandidates || 5));
}

export function getEmergingQueries(queries, {
  minImpressions = 3,
  max = 10,
} = {}) {
  return queries
    .filter((row) => row.impressions >= minImpressions)
    .sort((a, b) => b.impressions - a.impressions)
    .slice(0, max);
}
