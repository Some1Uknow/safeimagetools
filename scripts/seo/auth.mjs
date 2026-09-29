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

  if (!response.ok || !payload.access_token) {
    const reason = payload.error_description || payload.error || `HTTP ${response.status}`;
    throw new Error(`Unable to authenticate with Search Console: ${reason}`);
  }

  return payload.access_token;
}

export function getSearchConsoleProperty(env = process.env) {
  return required(env, "GSC_PROPERTY");
}
