import assert from "node:assert/strict";
import { test } from "node:test";
import { glob, readFile } from "node:fs/promises";
import handler, { normalizeRewrittenUrl } from "../api/router.ts";

test("rewrite transport capture does not pollute strict billing queries", () => {
  assert.equal(normalizeRewrittenUrl("/api/billing/checkout-status?attemptId=abc&path=checkout-status"), "/api/billing/checkout-status?attemptId=abc");
  assert.equal(normalizeRewrittenUrl("/api/auth/callback/google?code=test&path=callback%2Fgoogle"), "/api/auth/callback/google?code=test");
  for (const query of ["path=foreign", "path=checkout-status&path=foreign", "unexpected=true"]) {
    assert.equal(normalizeRewrittenUrl(`/api/billing/checkout-status?${query}`), `/api/billing/checkout-status?${query}`);
  }
});

test("unknown API routes return a structured JSON 404", async () => {
  const headers = new Map<string, string>();
  let body = "";
  const response = {
    statusCode: 200,
    setHeader(name: string, value: string) { headers.set(name.toLowerCase(), value); },
    end(value: string) { body = value; },
  };
  await handler({ url: "/api/not-a-route" } as never, response as never);
  assert.equal(response.statusCode, 404);
  assert.match(headers.get("content-type") ?? "", /^application\/json/);
  assert.deepEqual(JSON.parse(body), {
    error: { code: "not_found", message: "API endpoint not found.", hint: "Public pages are described at /openapi.json, /llms.txt, and /developers. This site has no public image-processing API." },
  });
});


test("lazy API packaging includes shared preview settings and image handlers", async () => {
  const config = JSON.parse(await readFile(new URL("../vercel.json", import.meta.url), "utf8"));
  const files = new Set<string>();
  for await (const file of glob(config.functions["api/**/*.ts"].includeFiles)) files.add(file);
  for (const required of ["api/_handlers/images/download.ts", "api/_lib/image-config.ts", "lib/premium-pricing.ts", "lib/image-preview-settings.ts"]) {
    assert.ok(files.has(required), `Vercel function payload must include ${required}`);
  }
});
