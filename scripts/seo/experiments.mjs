import fs from "node:fs/promises";

export function parseExperimentLog(text) {
  const events = [];
  const startedIds = new Set();

  for (const [index, rawLine] of text.split(/\r?\n/).entries()) {
    const line = rawLine.trim();
    if (!line) continue;

    let event;
    try {
      event = JSON.parse(line);
    } catch {
      throw new Error(`Invalid JSON in experiments.jsonl at line ${index + 1}.`);
    }

    if (!event.event || !event.id) {
      throw new Error(`Experiment log line ${index + 1} must include event and id.`);
    }

    if (event.event === "started") {
      const pages = event.pages ?? [event.page];
      if (!Array.isArray(pages) || !pages.length || event.pages !== undefined && event.page !== undefined ||
          pages.some(page => typeof page !== "string" || !page.startsWith("/")) || !event.mergedAt) {
        throw new Error(`Started experiment ${event.id} must include page or pages and mergedAt.`);
      }
      if (startedIds.has(event.id)) {
        throw new Error(`Duplicate started experiment id: ${event.id}`);
      }
      startedIds.add(event.id);
    }

    events.push(event);
  }

  return events;
}

export async function readExperimentLog(path) {
  const text = await fs.readFile(path, "utf8");
  return parseExperimentLog(text);
}

export function latestStartedByPage(events) {
  const map = new Map();
  for (const event of events) {
    if (event.event !== "started") continue;
    for (const page of event.pages ?? [event.page]) {
      const existing = map.get(page);
      if (!existing || Date.parse(event.mergedAt) > Date.parse(existing.mergedAt)) {
        map.set(page, event);
      }
    }
  }
  return map;
}

export function getCooldown(page, events, {
  now = new Date(),
  cooldownDays = 21,
} = {}) {
  const latest = latestStartedByPage(events).get(page);
  if (!latest) return { blocked: false, latest: null, ageDays: null, remainingDays: 0 };

  const merged = new Date(`${latest.launchedAt ?? latest.mergedAt}T00:00:00Z`);
  if (Number.isNaN(merged.getTime())) {
    throw new Error(`Invalid mergedAt date for experiment ${latest.id}: ${latest.mergedAt}`);
  }

  const ageDays = Math.floor((now.getTime() - merged.getTime()) / 86400000);
  const remainingDays = Math.max(0, Math.max(cooldownDays, latest.cooldownDays ?? 0) - ageDays);

  return {
    blocked: remainingDays > 0,
    latest,
    ageDays,
    remainingDays,
  };
}
