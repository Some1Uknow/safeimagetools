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
  assert.equal((await fetch(`${origin}/api/sponsorship/apply`, { method: "POST", headers, body: "x".repeat(10000) })).status, 200);
  assert.equal((await fetch(`${origin}/api/sponsorship/apply`, { method: "POST", headers, body: "x".repeat(720001) })).status, 413);
});

test("worker manifest declares every runtime import in its deployment bundle", async () => {
  const { readdir, readFile } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const root = new URL("../", import.meta.url);
  const manifest = JSON.parse(await readFile(new URL("background-service/package.json", root), "utf8"));
  const files = ["lib/premium-pricing.ts", "lib/image-preview-settings.ts", "scripts/staging-worker.mjs"];
  async function collect(directory) {
    for (const entry of await readdir(new URL(directory, root), { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory() && !["node_modules", ".data"].includes(entry.name)) await collect(`${path}/`);
      else if (entry.isFile() && /\.(?:ts|mjs)$/.test(entry.name)) files.push(path);
    }
  }
  await collect("api/");
  await collect("background-service/");
  for (const path of files) {
    const source = await readFile(new URL(path, root), "utf8");
    for (const match of source.matchAll(/(?:from\s*|import\s*\()\s*["']([^"']+)["']/g)) {
      const specifier = match[1];
      if (specifier.startsWith(".") || specifier.startsWith("node:")) continue;
      const name = specifier.startsWith("@") ? specifier.split("/").slice(0, 2).join("/") : specifier.split("/")[0];
      assert.ok(manifest.dependencies[name], `${path}: missing worker dependency ${name}`);
    }
  }
});

test("trusted requests await readiness before admission; rejected requests never wake the database", async t => {
  let ready = false, wakes = 0, completions = 0;
  const gateway = createApiGateway(config, {
    beforeHandle: async () => { await new Promise(resolve => setTimeout(resolve, 10)); ready = true; wakes++; },
    afterHandle: () => { completions++; },
    router: async (_request, response) => { response.writeHead(ready ? 200 : 503).end(); },
  });
  const server = createServer(gateway); server.listen(0, "127.0.0.1"); await once(server, "listening");
  t.after(() => new Promise(resolve => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(`${origin}/api/image/jobs`)).status, 403);
  assert.equal(wakes, 0);
  assert.equal(completions, 0);
  assert.equal((await fetch(`${origin}/api/image/jobs`, { headers: { "x-sit-proxy-secret": secret } })).status, 200);
  assert.equal(wakes, 1);
  assert.equal(completions, 1);
});

test("wake policy separates admission, work writes, reads and rejected requests", async () => {
  const { needsImageHeartbeat, requestWake } = await import("../background-service/api-wake-policy.mjs");
  assert.equal(needsImageHeartbeat({ path: "/api/images/create", method: "POST" }), true);
  assert.equal(needsImageHeartbeat({ path: "/api/billing/plans", method: "GET" }), false);
  for (const path of ["/api/billing/plans", "/api/images/status", "/api/auth/get-session", "/api/not-a-route"]) {
    assert.equal(requestWake({ path, method: "GET", status: 200 }), null);
  }
  assert.equal(requestWake({ path: "/api/images/submit", method: "POST", status: 403 }), null);
  assert.equal(requestWake({ path: "/api/not-a-route", method: "POST", status: 200 }), null);
  assert.deepEqual(requestWake({ path: "/api/images/submit", method: "POST", status: 200 }), { reason: "image_write", image: true });
  assert.deepEqual(requestWake({ path: "/api/images/create", method: "POST", status: 201 }), { reason: "image_write", image: false });
  assert.deepEqual(requestWake({ path: "/api/dodo-webhook", method: "POST", status: 200 }), { reason: "webhook", billing: true, sponsorship: true });
  assert.deepEqual(requestWake({ path: "/api/images/create", method: "POST", status: 503 }), { reason: "image_write", image: false });
  assert.deepEqual(requestWake({ path: "/api/dodo-webhook", method: "POST", status: 503 }), { reason: "webhook", billing: true, sponsorship: true });
  assert.equal(requestWake({ path: "/api/not-a-route", method: "POST", status: 503 }), null);
  assert.equal(requestWake({ path: "/api/sponsorship/home-slots", method: "POST", status: 200 }).sponsorship, false);
});
