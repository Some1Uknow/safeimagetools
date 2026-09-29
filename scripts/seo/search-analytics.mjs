function metricRow(row = {}) {
  return {
    clicks: Number(row.clicks || 0),
    impressions: Number(row.impressions || 0),
    ctr: Number(row.ctr || 0),
    position: Number(row.position || 0),
  };
}

export function normalizeSummary(payload = {}) {
  const row = payload.rows?.[0];
  return metricRow(row);
}

export function normalizeDimensionRows(payload = {}, dimension) {
  return (payload.rows || []).map((row) => ({
    [dimension]: String(row.keys?.[0] || ""),
    ...metricRow(row),
  }));
}

function queryBody(window, dimensions = [], extra = {}) {
  return {
    startDate: window.startDate,
    endDate: window.endDate,
    type: "web",
    dataState: "final",
    rowLimit: 25000,
    ...(dimensions.length ? { dimensions } : {}),
    ...extra,
  };
}

export async function pullCoreSearchAnalytics(client, windows) {
  const [
    currentSummary,
    previousSummary,
    shortCurrentSummary,
    shortPreviousSummary,
    currentPages,
    previousPages,
    currentQueries,
  ] = await Promise.all([
    client.searchAnalytics(queryBody(windows.current)),
    client.searchAnalytics(queryBody(windows.previous)),
    client.searchAnalytics(queryBody(windows.shortCurrent)),
    client.searchAnalytics(queryBody(windows.shortPrevious)),
    client.searchAnalytics(queryBody(windows.current, ["page"])),
    client.searchAnalytics(queryBody(windows.previous, ["page"])),
    client.searchAnalytics(queryBody(windows.current, ["query"])),
  ]);

  return {
    summary: {
      current: normalizeSummary(currentSummary),
      previous: normalizeSummary(previousSummary),
      shortCurrent: normalizeSummary(shortCurrentSummary),
      shortPrevious: normalizeSummary(shortPreviousSummary),
    },
    pages: {
      current: normalizeDimensionRows(currentPages, "page"),
      previous: normalizeDimensionRows(previousPages, "page"),
    },
    queries: normalizeDimensionRows(currentQueries, "query"),
  };
}

export async function pullQueriesForPage(client, window, pageUrl) {
  const payload = await client.searchAnalytics(
    queryBody(window, ["query"], {
      dimensionFilterGroups: [
        {
          groupType: "and",
          filters: [
            {
              dimension: "page",
              operator: "equals",
              expression: pageUrl,
            },
          ],
        },
      ],
    }),
  );

  return normalizeDimensionRows(payload, "query");
}
