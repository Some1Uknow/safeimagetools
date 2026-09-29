export function normalizeInspection(url, payload = {}) {
  const result = payload.inspectionResult || {};
  const index = result.indexStatusResult || {};

  return {
    url,
    verdict: index.verdict || null,
    coverageState: index.coverageState || null,
    indexingState: index.indexingState || null,
    pageFetchState: index.pageFetchState || null,
    robotsTxtState: index.robotsTxtState || null,
    lastCrawlTime: index.lastCrawlTime || null,
    googleCanonical: index.googleCanonical || null,
    userCanonical: index.userCanonical || null,
    referringUrls: index.referringUrls || [],
    error: null,
  };
}

export async function inspectUrls(client, urls, { concurrency = 4 } = {}) {
  const safeConcurrency = Math.max(1, Math.min(10, Number(concurrency) || 1));
  const results = new Array(urls.length);
  let cursor = 0;

  async function worker() {
    while (true) {
      const index = cursor++;
      if (index >= urls.length) return;
      const url = urls[index];
      try {
        const payload = await client.inspectUrl(url);
        results[index] = normalizeInspection(url, payload);
      } catch (error) {
        results[index] = {
          url,
          verdict: null,
          coverageState: null,
          indexingState: null,
          pageFetchState: null,
          robotsTxtState: null,
          lastCrawlTime: null,
          googleCanonical: null,
          userCanonical: null,
          referringUrls: [],
          error: error.message,
        };
      }
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(safeConcurrency, Math.max(1, urls.length)) }, () => worker()),
  );

  return results;
}

export function summarizeInspections(inspections) {
  const successful = inspections.filter((item) => !item.error);
  const indexed = successful.filter((item) => item.verdict === "PASS");

  return {
    total: inspections.length,
    successful: successful.length,
    failed: inspections.length - successful.length,
    indexed: indexed.length,
    notIndexed: successful.length - indexed.length,
  };
}
