// Application code runs in the existing Railway process; request bodies stay streamed.
interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  API_PROXY_SECRET?: string;
  RAILWAY_API_ORIGIN?: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const incoming = new URL(request.url);
    if (!incoming.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);

    const unavailable = () => Response.json(
      { error: { code: "service_unavailable", message: "This service is temporarily unavailable. Try again shortly." } },
      {
        status: 503,
        headers: {
          "Cache-Control": "private, no-store",
          "X-Content-Type-Options": "nosniff",
          "X-Frame-Options": "DENY",
          "Referrer-Policy": "strict-origin-when-cross-origin",
          "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
        },
      },
    );

    if (!env.API_PROXY_SECRET || env.API_PROXY_SECRET.length < 32 || !env.RAILWAY_API_ORIGIN) {
      return unavailable();
    }

    let origin: URL;
    try {
      origin = new URL(env.RAILWAY_API_ORIGIN);
    } catch {
      return unavailable();
    }
    if (
      origin.protocol !== "https:" ||
      origin.origin !== env.RAILWAY_API_ORIGIN ||
      origin.username ||
      origin.password
    ) {
      return unavailable();
    }

    const headers = new Headers(request.headers);
    for (const name of [...headers.keys()]) {
      if (
        name.startsWith("x-sit-") ||
        name.startsWith("x-forwarded-") ||
        [
          "forwarded",
          "x-real-ip",
          "x-premium-client-ip",
          "host",
          "connection",
          "keep-alive",
          "proxy-connection",
          "proxy-authorization",
          "transfer-encoding",
          "upgrade",
          "te",
          "trailer",
        ].includes(name)
      ) {
        headers.delete(name);
      }
    }

    headers.set("x-sit-proxy-secret", env.API_PROXY_SECRET);
    const clientIp = request.headers.get("CF-Connecting-IP");
    if (clientIp) headers.set("x-sit-client-ip", clientIp);
    headers.delete("CF-Connecting-IP");

    try {
      const response = await fetch(origin.origin + incoming.pathname + incoming.search, {
        method: request.method,
        headers,
        body: request.body,
        redirect: "manual",
        signal: AbortSignal.timeout(30000),
      });
      const outgoing = new Response(response.body, response);
      outgoing.headers.set("Cache-Control", "private, no-store");
      return outgoing;
    } catch {
      return unavailable();
    }
  },
};
