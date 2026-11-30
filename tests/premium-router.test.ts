import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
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


test("the API release source set includes the shared image handlers and settings", async () => {
  const script = await readFile(new URL("../scripts/prepare-premium-release.mjs", import.meta.url), "utf8");
  const trackedList = script.match(/git\(\["ls-files", "-z", "--", ([^\]]+)\]/)?.[1] ?? "";
  for (const required of ["\"api\"", "lib/premium-pricing.ts", "lib/image-preview-settings.ts"]) {
    assert.ok(trackedList.includes(required), `API release source set must include ${required}`);
  }
  assert.ok(
    await import("node:fs").then(fs => fs.existsSync(new URL("../api/_handlers/images/download.ts", import.meta.url))),
    "api/_handlers/images/download.ts must exist",
  );
  assert.ok(
    await import("node:fs").then(fs => fs.existsSync(new URL("../api/_lib/image-config.ts", import.meta.url))),
    "api/_lib/image-config.ts must exist",
  );
});
