import assert from "node:assert/strict";
import test from "node:test";
import worker from "../cloudflare/worker.ts";

function environment() {
  const paths: string[] = [];
  const ASSETS = {
    async fetch(request: Request) {
      const path = new URL(request.url).pathname;
      paths.push(path);
      if (path === "/agent-markdown/index.md" || path === "/agent-markdown/guides/example.md") {
        return new Response(request.method === "HEAD" ? null : "# Example\n", { headers: { "Content-Type": "text/markdown", ETag: '"old"' } });
      }
      if (path === "/style.css") return new Response("body{}", { headers: { "Content-Type": "text/css" } });
      if (path.endsWith(".md")) return new Response("Not found", { status: 404 });
      return new Response("<main>Browser HTML</main>", { headers: { "Content-Type": "text/html", Vary: "Accept-Language" } });
    },
  };
  return { env: { ASSETS }, paths };
}

test("explicit Markdown requests receive generated text while browsers receive HTML", async () => {
  const { env, paths } = environment();
  const markdown = await worker.fetch(new Request("https://safeimagetools.com/", { headers: { Accept: "text/html, text/markdown;q=0.9" } }), env);
  assert.equal(markdown.headers.get("Content-Type"), "text/markdown; charset=utf-8");
  assert.equal(markdown.headers.get("Content-Signal"), "ai-train=no, search=yes, ai-input=yes");
  assert.equal(markdown.headers.get("Vary"), "Accept");
  assert.equal(markdown.headers.get("Cache-Control"), "private, no-store");
  assert.equal(markdown.headers.get("ETag"), null);
  assert.equal(await markdown.text(), "# Example\n");
  assert.deepEqual(paths, ["/agent-markdown/index.md"]);

  const html = await worker.fetch(new Request("https://safeimagetools.com/", { headers: { Accept: "text/html" } }), env);
  assert.equal(await html.text(), "<main>Browser HTML</main>");
  assert.equal(html.headers.get("Content-Signal"), "ai-train=no, search=yes, ai-input=yes");
  assert.equal(html.headers.get("Vary"), "Accept-Language, Accept");
});

test("private routes, assets, rejected media types, and unknown pages remain unchanged", async () => {
  const { env, paths } = environment();
  for (const route of ["/account", "/billing/success", "/sign-in", "/style.css"]) {
    const response = await worker.fetch(new Request(`https://safeimagetools.com${route}`, { headers: { Accept: "text/markdown" } }), env);
    assert.equal(response.headers.get("Content-Signal"), null);
  }
  await worker.fetch(new Request("https://safeimagetools.com/", { headers: { Accept: "text/markdown;q=0" } }), env);
  await worker.fetch(new Request("https://safeimagetools.com/missing", { headers: { Accept: "text/markdown" } }), env);
  assert.deepEqual(paths, ["/account", "/billing/success", "/sign-in", "/style.css", "/", "/agent-markdown/missing.md", "/missing"]);
  assert.equal((await worker.fetch(new Request("https://safeimagetools.com/api/billing/plans", { headers: { Accept: "text/markdown" } }), env)).status, 503);
});

test("HEAD requests return Markdown headers without a body", async () => {
  const { env } = environment();
  const response = await worker.fetch(new Request("https://safeimagetools.com/guides/example", { method: "HEAD", headers: { Accept: "text/markdown" } }), env);
  assert.equal(response.headers.get("Content-Type"), "text/markdown; charset=utf-8");
  assert.equal(response.headers.get("Content-Signal"), "ai-train=no, search=yes, ai-input=yes");
  assert.equal(await response.text(), "");
});

test("empty backend API 404 becomes JSON without changing other backend errors", async () => {
  const originalFetch = globalThis.fetch;
  let backendResponse = new Response(null, { status: 404, headers: { "X-Robots-Tag": "noindex, nofollow" } });
  globalThis.fetch = async () => backendResponse;
  const env = { ...environment().env, API_PROXY_SECRET: "a".repeat(32), RAILWAY_API_ORIGIN: "https://premium-worker-staging-staging.up.railway.app" };
  try {
    const empty = await worker.fetch(new Request("https://safeimagetools-staging.example/api/not-a-route"), env);
    assert.equal(empty.status, 404);
    assert.equal(empty.headers.get("Content-Type"), "application/json; charset=utf-8");
    assert.equal(empty.headers.get("X-Robots-Tag"), "noindex, nofollow");
    assert.deepEqual((await empty.json()).error, { code: "not_found", message: "API endpoint not found.", hint: "Check the request path and method." });

    backendResponse = Response.json({ error: { code: "job_not_found" } }, { status: 404 });
    const existing = await worker.fetch(new Request("https://safeimagetools-staging.example/api/images/status"), env);
    assert.deepEqual((await existing.json()).error, { code: "job_not_found" });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
