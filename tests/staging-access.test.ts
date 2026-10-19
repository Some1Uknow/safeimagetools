import { test } from "node:test";
import assert from "node:assert/strict";
import { stagingAccess } from "../api/_lib/staging-access.ts";

const env = { PREMIUM_DEPLOYMENT_ENVIRONMENT: "staging", STAGING_ACCESS_USERNAME: "tester", STAGING_ACCESS_PASSWORD: "test-password" };
const request = (path: string, method = "GET", credential?: string) => new Request(`https://staging.iloveimg.fun${path}`, {
  method, headers: credential ? { authorization: `Basic ${Buffer.from(credential).toString("base64")}` } : {},
});
test("all staging pages, assets and APIs require the outer password", () => {
  for (const path of ["/", "/sign-in", "/pricing", "/_astro/app.js", "/api/auth/callback/google", "/api/images/download", "/api/router", "/api/dodo-webhook"]) {
    assert.equal(stagingAccess(request(path), env)?.status, 401);
    assert.equal(stagingAccess(request(path, "GET", "tester:wrong"), env)?.status, 401);
    assert.equal(stagingAccess(request(path, "GET", "tester:test-password"), env), null);
  }
});
test("only exact POST webhook ingress bypasses the outer gate", () => {
  assert.equal(stagingAccess(request("/api/dodo-webhook", "POST"), env), null);
  for (const path of ["/api/dodo-webhook/", "/api/dodo-webhook/other", "/api/checkout"]) {
    assert.equal(stagingAccess(request(path, "POST"), env)?.status, 401);
  }
});
test("missing configuration fails closed and production remains unchanged", () => {
  assert.equal(stagingAccess(request("/"), {})?.status, 401);
  assert.equal(stagingAccess(new Request("https://preview.vercel.app/"), { PREMIUM_DEPLOYMENT_ENVIRONMENT: "staging" })?.status, 401);
  assert.equal(stagingAccess(new Request("https://safeimagetools.com/"), {}), null);
});
test("only the explicitly approved public staging host skips the password", () => {
  const publicEnv = { ...env, STAGING_PUBLIC_HOST: "staging-random.iloveimg.fun" };
  assert.equal(stagingAccess(new Request("https://staging-random.iloveimg.fun/sign-in"), publicEnv), null);
  assert.equal(stagingAccess(request("/sign-in"), publicEnv)?.status, 401);
  assert.equal(stagingAccess(new Request("https://preview.vercel.app/sign-in"), publicEnv)?.status, 401);
});
