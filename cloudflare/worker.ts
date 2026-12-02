// Application code runs in the existing Railway process; request bodies stay streamed.
interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  API_PROXY_SECRET?: string;
  RAILWAY_API_ORIGIN?: string;
  // Batch 4D.9: staging-only detector backend. Absent in production => route disabled.
  DETECTOR_RAILWAY_ORIGIN?: string;
  DETECTOR_API_SECRET?: string;
}

const contentSignal = "ai-train=no, search=yes, ai-input=yes";
const productionWorkersHost = "safeimagetools.raghu250407.workers.dev";
const discoveryLink = '</llms.txt>; rel="describedby", </openapi.json>; rel="service-desc", </developers>; rel="service-doc"';
const privatePage = /^\/(?:advertise\/(?:admin|portal)|api|account|billing|subscribe|sign-in|sign-up|forgot-password|reset-password)(?:\.html|\/|$)/;
const detectorModelPath = "/models/detectra-v3-vits16-384-d8709d3c39aa69ab862748badce0d4a06e90bf4c.onnx";
const detectorModelSource = "https://huggingface.co/Vontra/detectra-v1/resolve/d8709d3c39aa69ab862748badce0d4a06e90bf4c/model.onnx";
const frontierModelPath = "/models/frontier-community-forensics-2026-08-16db135220b318d811b207db576d90368980b595.onnx";
const frontierModelSource = "https://huggingface.co/Thermostatic/community-forensics-frontier-detector-2026-08/resolve/16db135220b318d811b207db576d90368980b595/community_forensics_frontier_fp16.onnx";

function acceptsMarkdown(accept: string | null): boolean {
  return accept?.split(",").some((entry) => {
    const [type, ...parameters] = entry.trim().toLowerCase().split(";");
    if (type !== "text/markdown") return false;
    const quality = parameters.find((parameter) => parameter.trim().startsWith("q="));
    return !quality || Number(quality.trim().slice(2)) > 0;
  }) ?? false;
}

// Batch 4D.9 — staging-only AI detector backend route (Cloudflare -> Railway).
// Active only when DETECTOR_RAILWAY_ORIGIN / DETECTOR_API_SECRET are deployed
// (staging). Production keeps the client-side WASM path: with no variables the
// route answers 503 and the browser falls back to local inference.
const detectorPath = "/api/ai-detector/detect";
const detectorUploadLimit = 25 * 1024 * 1024;
const detectorRate = { windowMs: 60_000, max: 10, burst: 20 };
const detectorBuckets = new Map<string, { tokens: number; updated: number }>();

function detectorRateLimited(ip: string, now: number): boolean {
  const refillPerMs = detectorRate.max / detectorRate.windowMs;
  const bucket = detectorBuckets.get(ip) ?? { tokens: detectorRate.burst, updated: now };
  bucket.tokens = Math.min(detectorRate.burst, bucket.tokens + (now - bucket.updated) * refillPerMs);
  bucket.updated = now;
  if (bucket.tokens < 1) {
    detectorBuckets.set(ip, bucket);
    return true;
  }
  bucket.tokens -= 1;
  detectorBuckets.set(ip, bucket);
  if (detectorBuckets.size > 10_000) detectorBuckets.clear();
  return false;
}

async function handleDetector(request: Request, incoming: URL, env: Env): Promise<Response | null> {
  if (incoming.pathname !== detectorPath || request.method !== "POST") return null;
  const json = (status: number, code: string, message: string, extra: Record<string, string> = {}) =>
    new Response(JSON.stringify({ error: { code, message } }), {
      status,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", ...extra },
    });
  if (!env.DETECTOR_API_SECRET || env.DETECTOR_API_SECRET.length < 32 || !env.DETECTOR_RAILWAY_ORIGIN) {
    return json(503, "detector_unavailable", "The detector service is not available.");
  }
  let origin: URL;
  try {
    origin = new URL(env.DETECTOR_RAILWAY_ORIGIN);
  } catch {
    return json(503, "detector_unavailable", "The detector service is not available.");
  }
  if (origin.protocol !== "https:" || origin.origin !== env.DETECTOR_RAILWAY_ORIGIN || origin.username || origin.password) {
    return json(503, "detector_unavailable", "The detector service is not available.");
  }
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > detectorUploadLimit) {
    return json(413, "upload_too_large", "This image is larger than the 25 MB limit.");
  }
  const ip = request.headers.get("CF-Connecting-IP") ?? "unknown";
  if (detectorRateLimited(ip, Date.now())) {
    return json(429, "rate_limited", "Too many detector requests. Try again shortly.", { "Retry-After": "30" });
  }
  try {
    const chunks: Uint8Array[] = [];
    let bytes = 0;
    const reader = request.body?.getReader();
    if (!reader) return json(400, "empty_upload", "An image is required.");
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      bytes += part.value.byteLength;
      if (bytes > detectorUploadLimit) { await reader.cancel(); return json(413, "upload_too_large", "This image is larger than the 25 MB limit."); }
      chunks.push(part.value);
    }
    const body = new Uint8Array(bytes);
    let offset = 0;
    for (const chunk of chunks) { body.set(chunk, offset); offset += chunk.byteLength; }
    const response = await fetch(origin.origin + "/detect", {
      method: "POST",
      headers: { "x-sit-proxy-secret": env.DETECTOR_API_SECRET, "content-type": request.headers.get("content-type") ?? "application/octet-stream", "x-sit-client-ip": ip },
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.headers.get("content-type")?.includes("application/json") || (response.status >= 300 && response.status < 400)) return json(502, "detector_invalid_response", "The detector returned an invalid response.");
    const outgoing = new Response(response.body, response);
    outgoing.headers.set("Cache-Control", "private, no-store");
    return outgoing;
  } catch {
    return json(504, "detector_timeout", "The detector service did not respond in time.");
  }
}

function varyByAccept(response: Response): Response {
  if (!response.headers.get("Content-Type")?.includes("text/html")) return response;
  const outgoing = new Response(response.body, response);
  const vary = outgoing.headers.get("Vary");
  if (!vary?.split(",").some((value) => value.trim().toLowerCase() === "accept")) {
    outgoing.headers.set("Vary", vary ? `${vary}, Accept` : "Accept");
  }
  return outgoing;
}

function notFoundMarkdown(origin: string): string {
  return [
    "# Page not found",
    "",
    "This SafeImageTools URL does not exist. Do not retry it. There is no public image-processing API at this address.",
    "",
    `- [Homepage](${origin}/)`,
    `- [Sitemap](${origin}/sitemap.xml)`,
    `- [llms.txt](${origin}/llms.txt)`,
    `- [Developers](${origin}/developers)`,
    `- [openapi.json](${origin}/openapi.json)`,
    "",
  ].join("\n");
}

function markdownNotFound(request: Request): Response {
  const body = notFoundMarkdown(new URL(request.url).origin);
  return new Response(request.method === "HEAD" ? null : body, {
    status: 404,
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Cache-Control": "private, no-store",
      "Vary": "Accept",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function addPublicContentSignal(response: Response, pathname: string): Response {
  if (response.status >= 400 || privatePage.test(pathname)) return response;
  const contentType = response.headers.get("Content-Type")?.toLowerCase() ?? "";
  if (!contentType.includes("text/html") && !contentType.includes("text/markdown")) return response;
  const outgoing = new Response(response.body, response);
  outgoing.headers.set("Content-Signal", contentSignal);
  return outgoing;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const incoming = new URL(request.url);
    if (incoming.pathname === detectorModelPath || incoming.pathname === frontierModelPath) {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response("Method Not Allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
      }
      const model = await fetch(incoming.pathname === detectorModelPath ? detectorModelSource : frontierModelSource, { redirect: "follow" });
      const headers = new Headers(model.headers);
      headers.set("Content-Type", "application/octet-stream");
      headers.set("Cache-Control", "public, max-age=31536000, immutable");
      headers.set("X-Content-Type-Options", "nosniff");
      return new Response(request.method === "HEAD" ? null : model.body, { status: model.status, headers });
    }
    const detectorResponse = await handleDetector(request, incoming, env);
    if (detectorResponse) return detectorResponse;
    if (!incoming.pathname.startsWith("/api/")) {
      if (
        (request.method === "GET" || request.method === "HEAD") &&
        !request.headers.has("Range") &&
        !privatePage.test(incoming.pathname) &&
        (!/\.[^/]+$/.test(incoming.pathname) || incoming.pathname.endsWith(".html")) &&
        acceptsMarkdown(request.headers.get("Accept"))
      ) {
        const markdownUrl = new URL(incoming);
        const page = incoming.pathname.replace(/\/?$/, "").replace(/\.html$/, "") || "/index";
        markdownUrl.pathname = `/agent-markdown${page}.md`;
        const asset = await env.ASSETS.fetch(new Request(markdownUrl, { method: request.method }));
        if (asset.status === 404) return markdownNotFound(request);
        if (asset.ok && asset.headers.get("Content-Type")?.toLowerCase().includes("text/markdown")) {
          const outgoing = new Response(request.method === "HEAD" ? null : asset.body, asset);
          outgoing.headers.set("Content-Type", "text/markdown; charset=utf-8");
          if (incoming.hostname === productionWorkersHost) outgoing.headers.set("X-Robots-Tag", "noindex");
          outgoing.headers.set("Content-Signal", contentSignal);
          outgoing.headers.set("Cache-Control", "private, no-store");
          outgoing.headers.set("Vary", "Accept");
          if (incoming.pathname === "/" || incoming.pathname === "/index.html") outgoing.headers.set("Link", discoveryLink);
          outgoing.headers.set("X-Content-Type-Options", "nosniff");
          for (const name of ["Content-Length", "Content-Encoding", "Content-Range", "ETag", "Last-Modified"]) outgoing.headers.delete(name);
          return outgoing;
        }
      }
      const assetResponse = addPublicContentSignal(varyByAccept(await env.ASSETS.fetch(request)), incoming.pathname);
      if (incoming.hostname === productionWorkersHost && /^(text\/html|text\/markdown)\b/i.test(assetResponse.headers.get("Content-Type") ?? "")) {
        assetResponse.headers.set("X-Robots-Tag", "noindex");
      }
      if ((request.method === "GET" || request.method === "HEAD") && (incoming.pathname === "/" || incoming.pathname === "/index.html") && assetResponse.ok) {
        assetResponse.headers.set("Link", discoveryLink);
      }
      const pagePath = !/\.[^/]+$/.test(incoming.pathname) || incoming.pathname.endsWith(".html");
      if (
        assetResponse.status === 404 &&
        (request.method === "GET" || request.method === "HEAD") &&
        pagePath &&
        incoming.pathname !== "/404" &&
        incoming.pathname !== "/404.html"
      ) {
        const pageUrl = new URL(request.url);
        pageUrl.pathname = "/404.html";
        pageUrl.search = "";
        const page = await env.ASSETS.fetch(new Request(pageUrl, { method: request.method }));
        if (page.ok) {
          const headers = new Headers(page.headers);
          headers.set("X-Robots-Tag", "noindex, nofollow");
          headers.set("Cache-Control", "public, max-age=0, must-revalidate");
          return new Response(request.method === "HEAD" ? null : page.body, { status: 404, headers });
        }
      }
      return assetResponse;
    }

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
      if (response.status === 404 && !response.headers.has("Content-Type") && !(await response.clone().text()).trim()) {
        const errorHeaders = new Headers(response.headers);
        errorHeaders.delete("Content-Length");
        errorHeaders.set("Content-Type", "application/json; charset=utf-8");
        errorHeaders.set("Cache-Control", "private, no-store");
        errorHeaders.set("X-Content-Type-Options", "nosniff");
        return new Response(JSON.stringify({ error: { code: "not_found", message: "API endpoint not found.", hint: "Public pages are described at /openapi.json, /llms.txt, and /developers. This site has no public image-processing API." } }), { status: 404, headers: errorHeaders });
      }
      const outgoing = new Response(response.body, response);
      outgoing.headers.set("Cache-Control", "private, no-store");
      return outgoing;
    } catch {
      return unavailable();
    }
  },
};
