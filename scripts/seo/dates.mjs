const DAY_MS = 24 * 60 * 60 * 1000;

function asUtcDate(value) {
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  if (Number.isNaN(date.getTime())) throw new Error(`Invalid date: ${value}`);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function addDays(date, days) {
  return new Date(date.getTime() + days * DAY_MS);
}

export function formatDate(date) {
  return date.toISOString().slice(0, 10);
}

function windowEnding(endDate, days) {
  if (!Number.isInteger(days) || days < 1) throw new Error("Window days must be a positive integer.");
  const end = asUtcDate(endDate);
  const start = addDays(end, -(days - 1));
  return { startDate: formatDate(start), endDate: formatDate(end) };
}

export function buildReportingWindows(
  now = new Date(),
  { lagDays = 3, currentWindowDays = 28, shortWindowDays = 7 } = {},
) {
  if (!Number.isInteger(lagDays) || lagDays < 0) throw new Error("lagDays must be a non-negative integer.");

  const today = asUtcDate(now);
  const dataEnd = addDays(today, -lagDays);

  const current = windowEnding(dataEnd, currentWindowDays);
  const currentStart = asUtcDate(current.startDate);
  const previous = windowEnding(addDays(currentStart, -1), currentWindowDays);

  const shortCurrent = windowEnding(dataEnd, shortWindowDays);
  const shortStart = asUtcDate(shortCurrent.startDate);
  const shortPrevious = windowEnding(addDays(shortStart, -1), shortWindowDays);

  return {
    generatedAt: now.toISOString(),
    dataThrough: formatDate(dataEnd),
    current,
    previous,
    shortCurrent,
    shortPrevious,
  };
}
