const TOKEN_URL = "https://oauth2.googleapis.com/token";

function required(env, name) {
  const value = env[name];
  if (!value) throw new Error(`Missing required Search Console credential: ${name}`);
  return value;
}

export async function getSearchConsoleAccessToken({
  env = process.env,
  fetchImpl = fetch,
} = {}) {
  const clientId = required(env, "GSC_CLIENT_ID");
  const clientSecret = required(env, "GSC_CLIENT_SECRET");
  const refreshToken = required(env, "GSC_REFRESH_TOKEN");

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });

  const response = await fetchImpl(TOKEN_URL, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });

  let payload = {};
  try {
    payload = await response.json();
  } catch {
    // Avoid echoing raw auth responses because they may contain sensitive material.
  }

  if (!response.ok || !payload?.access_token) {
    // Only emit fixed messages. Provider error bodies may echo sensitive values.
    const reason = payload?.error === "invalid_grant"
      ? "Google rejected the refresh grant. Reauthorize read-only access and replace GSC_REFRESH_TOKEN for this OAuth client."
      : payload?.error === "invalid_client"
        ? "Google rejected the OAuth client. Check GSC_CLIENT_ID and GSC_CLIENT_SECRET."
        : `HTTP ${response.status}. Verify the Google OAuth client and its refresh grant.`;
    throw new Error(`Unable to authenticate with Search Console: ${reason}`);
  }

  return payload.access_token;
}

export function getSearchConsoleProperty(env = process.env) {
  return required(env, "GSC_PROPERTY");
}

export function assertPropertyMatchesSiteOrigin(property, siteOrigin) {
  const site = new URL(siteOrigin);
  let matches = false;
  if (property.startsWith("sc-domain:")) {
    const domain = property.slice("sc-domain:".length).toLowerCase();
    matches = /^[a-z0-9.-]+$/.test(domain) && (site.hostname === domain || site.hostname.endsWith(`.${domain}`));
  } else {
    try { const prefix = new URL(property); matches = prefix.origin === site.origin && prefix.pathname === "/" && !prefix.search && !prefix.hash; } catch { /* Invalid or unrelated property fails closed below. */ }
  }
  if (!matches) throw new Error("GSC_PROPERTY does not cover the configured site origin. Verify the new-domain Search Console property before reporting.");
}
