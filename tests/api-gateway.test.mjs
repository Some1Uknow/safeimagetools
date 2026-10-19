import assert from "node:assert/strict";
import test from "node:test";
import { createServer } from "node:http";
import { once } from "node:events";
import { createApiGateway } from "../background-service/api-gateway.mjs";
import { trustedProxyClientIp } from "../api/_lib/trusted-proxy.ts";
const secret = "gateway-test-secret-000000000000000000000";
const config = { NODE_ENV: "test", RAILWAY_API_ENABLED: "1", API_PROXY_SECRET: secret, BETTER_AUTH_URL: "https://safeimagetools.com" };

test("API gateway is opt-in and rejects invalid production origin/secret", () => {
  assert.equal(createApiGateway({}), null);
  assert.throws(() => createApiGateway({ ...config, API_PROXY_SECRET: "short" }), /secret_required/);
  assert.throws(() => createApiGateway({ ...config, NODE_ENV: "production", BETTER_AUTH_URL: "http://safeimagetools.com" }), /origin_invalid/);
});

test("gateway preserves API routing and bounded bodies while authenticating the edge", async t => {
  const calls = [];
  const handler = async (req, res) => {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    calls.push({ url: req.url, ip: trustedProxyClientIp(req), headers: req.headers, body: Buffer.concat(chunks).toString() });
    res.writeHead(200, { "Content-Type": "application/json" }).end(JSON.stringify({ ok: true }));
  };
  const gateway = createApiGateway(config, { router: handler, webhook: handler });
  const server = createServer(gateway); server.listen(0, "127.0.0.1"); await once(server, "listening");
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(`${origin}/api/billing/plans`)).status, 403); assert.equal(calls.length, 0);
  const headers = { "x-sit-proxy-secret": secret, "x-sit-client-ip": "203.0.113.7", "x-forwarded-for": "spoof", "x-premium-client-ip": "spoof", "cf-connecting-ip": "spoof", Origin: config.BETTER_AUTH_URL };
  const response = await fetch(`${origin}/api/example?path=keep`, { method: "POST", headers, body: "sample" });
  assert.equal(response.status, 200); assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(calls[0].url, "/api/example?path=keep"); assert.equal(calls[0].ip, "203.0.113.7"); assert.equal(calls[0].body, "sample");
  assert.equal(calls[0].headers["x-forwarded-for"], undefined); assert.equal(calls[0].headers["x-sit-proxy-secret"], undefined); assert.equal(calls[0].headers["cf-connecting-ip"], undefined);
  assert.equal(calls[0].headers.host, "safeimagetools.com"); assert.equal(calls[0].headers["x-forwarded-proto"], "https");
  assert.equal((await fetch(`${origin}/api/example`, { method: "POST", headers, body: "x".repeat(8193) })).status, 413);
  assert.equal(calls.length, 1);
  assert.equal((await fetch(`${origin}/api/dodo-webhook`, { method: "POST", headers, body: "x".repeat(9000) })).status, 200);
  assert.equal(calls.length, 2); // A larger signed-webhook envelope reaches its signature-checking handler.
});
