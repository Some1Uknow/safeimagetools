const WEBMASTERS_BASE = "https://www.googleapis.com/webmasters/v3";
const INSPECTION_URL = "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect";

async function readJson(response) {
  const text = await response.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Search Console returned invalid JSON (HTTP ${response.status}).`);
  }
}

export function createGscClient({
  accessToken,
  property,
  fetchImpl = fetch,
}) {
  if (!accessToken) throw new Error("Search Console access token is required.");
  if (!property) throw new Error("Search Console property is required.");

  const encodedProperty = encodeURIComponent(property);

  async function request(url, options = {}) {
    const response = await fetchImpl(url, {
      ...options,
      headers: {
        authorization: `Bearer ${accessToken}`,
        ...(options.body ? { "content-type": "application/json" } : {}),
        ...(options.headers || {}),
      },
    });

    const payload = await readJson(response);
    if (!response.ok) {
      const message =
        payload?.error?.message ||
        payload?.error_description ||
        `HTTP ${response.status}`;
      throw new Error(`Search Console API request failed: ${message}`);
    }
    return payload;
  }

  return {
    property,

    searchAnalytics(body) {
      return request(
        `${WEBMASTERS_BASE}/sites/${encodedProperty}/searchAnalytics/query`,
        { method: "POST", body: JSON.stringify(body) },
      );
    },

    listSitemaps() {
      return request(`${WEBMASTERS_BASE}/sites/${encodedProperty}/sitemaps`);
    },

    inspectUrl(inspectionUrl) {
      return request(INSPECTION_URL, {
        method: "POST",
        body: JSON.stringify({
          inspectionUrl,
          siteUrl: property,
          languageCode: "en-US",
        }),
      });
    },
  };
}
