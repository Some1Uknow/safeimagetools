import { createHash, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { Readable } from "node:stream";
import { markTrustedProxyRequest } from "../api/_lib/trusted-proxy.ts";
import { stagingAccess } from "../api/_lib/staging-access.ts";

const securityHeaders = {
  "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
  "Cache-Control": "private, no-store",
};
function boundedBody(request, limit) {
  return new Promise((resolve, reject) => {
    const chunks = []; let size = 0;
    const timer = setTimeout(() => finish(new Error("body_timeout")), 15000);
    const cleanup = () => {
      clearTimeout(timer);
      request.off("data", onData); request.off("end", onEnd);
      request.off("aborted", onAborted); request.off("error", onError);
    };
    const finish = (error, body) => { cleanup(); if (error) reject(error); else resolve(body); };
    const onData = (chunk) => {
      size += chunk.length;
      if (size > limit) { finish(null, null); request.resume(); }
      else chunks.push(chunk);
    };
    const onEnd = () => finish(null, Buffer.concat(chunks, size));
    const onAborted = () => finish(new Error("body_aborted"));
    const onError = () => finish(new Error("body_unavailable"));
    request.on("data", onData); request.once("end", onEnd);
    request.once("aborted", onAborted); request.once("error", onError);
  });
}
export function createApiGateway(env = process.env, handlers = {}) {
  if (env.RAILWAY_API_ENABLED !== "1") return null;
  const secret = env.API_PROXY_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) throw new Error("api_proxy_secret_required");
  const publicOrigin = new URL(env.BETTER_AUTH_URL);
  if (!["http:", "https:"].includes(publicOrigin.protocol) || publicOrigin.origin !== env.BETTER_AUTH_URL || publicOrigin.username || publicOrigin.password || (env.NODE_ENV === "production" && publicOrigin.protocol !== "https:")) throw new Error("api_public_origin_invalid");
  const expected = createHash("sha256").update(secret).digest();
  const staging = env.PREMIUM_DEPLOYMENT_ENVIRONMENT === "staging";
  return async (request, response) => {
    request.on("error", () => undefined);
    const path = new URL(request.url ?? "/", publicOrigin).pathname;
    for (const [name, value] of Object.entries(securityHeaders)) response.setHeader(name, value);
    if (staging) response.setHeader("X-Robots-Tag", "noindex, nofollow");
    const deny = (status, code, message) => {
      response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
      response.end(JSON.stringify({ error: { code, message } })); request.resume();
    };
    const supplied = request.headers["x-sit-proxy-secret"];
    if (typeof supplied !== "string" || !timingSafeEqual(expected, createHash("sha256").update(supplied).digest())) {
      deny(403, "origin_forbidden", "This endpoint requires the site gateway."); return;
    }
    const ip = request.headers["x-sit-client-ip"];
    const clientIp = typeof ip === "string" && isIP(ip) ? ip : undefined;
    const headers = { ...request.headers };
    for (const name of Object.keys(headers)) {
      if (name.startsWith("x-forwarded-") || name.startsWith("x-sit-") || ["forwarded", "x-real-ip", "cf-connecting-ip", "x-premium-client-ip"].includes(name)) delete headers[name];
    }
    headers.host = publicOrigin.host;
    headers["x-forwarded-host"] = publicOrigin.host;
    headers["x-forwarded-proto"] = publicOrigin.protocol.slice(0, -1);
    if (clientIp) headers["x-premium-client-ip"] = clientIp;
    const webHeaders = new Headers();
    for (const [name, value] of Object.entries(headers)) if (typeof value === "string") webHeaders.set(name, value);
    const gate = stagingAccess(new Request(new URL(request.url ?? "/", publicOrigin), { method: request.method === "POST" ? "POST" : "GET", headers: webHeaders }), env);
    if (gate) {
      for (const [name, value] of gate.headers) response.setHeader(name, value);
      response.writeHead(gate.status).end(await gate.text()); request.resume(); return;
    }
    const webhook = path === "/api/dodo-webhook";
    const maxBytes = webhook ? 1024 * 1024 : ["/api/sponsorship/submit", "/api/sponsorship/apply"].includes(path) ? 720000 : 8 * 1024;
    const declared = Number(request.headers["content-length"]);
    if (Number.isFinite(declared) && declared > maxBytes) {
      deny(413, webhook ? "webhook_too_large" : "request_body_too_large", "Request body is too large."); return;
    }
    const started = performance.now();
    response.once("finish", () => console.log(JSON.stringify({ event: "api_request", path, status: response.statusCode, wallMs: Math.round(performance.now() - started) })));
    try {
      const body = await boundedBody(request, maxBytes);
      if (body === null) { deny(413, webhook ? "webhook_too_large" : "request_body_too_large", "Request body is too large."); return; }
      delete headers["transfer-encoding"];
      if (body.length) headers["content-length"] = String(body.length); else delete headers["content-length"];
      const replay = Readable.from(body.length ? [body] : []);
      Object.assign(replay, {
        url: request.url, method: request.method, headers, rawHeaders: Object.entries(headers).flatMap(([name, value]) => typeof value === "string" ? [name, value] : []),
        rawTrailers: [], trailers: {},
        httpVersion: request.httpVersion, httpVersionMajor: request.httpVersionMajor,
        httpVersionMinor: request.httpVersionMinor, socket: request.socket, complete: true,
      });
      markTrustedProxyRequest(replay, clientIp);
      const handler = webhook ? handlers.webhook ?? (await import("../api/dodo-webhook.ts")).default : handlers.router ?? (await import("../api/router.ts")).default;
      await handlers.beforeHandle?.({ path, method: request.method });
      try { await handler(replay, response); }
      finally { await handlers.afterHandle?.({ path, method: request.method, status: response.statusCode }); }
    } catch {
      if (!response.headersSent) deny(503, "service_unavailable", "This service is temporarily unavailable. Try again shortly.");
      else response.end();
    }
  };
}
