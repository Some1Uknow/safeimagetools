import assert from "node:assert/strict";
import { test } from "node:test";
import { configurePremiumTestEnvironment } from "../support/premium-server.mjs";

configurePremiumTestEnvironment();
process.env.TEST_DATABASE_URL = "postgres://premium_test:premium_test@127.0.0.1:5432/premium_test?application_name=premium-test";

const { isAllowedAuthReturnPath } = await import("../../api/_lib/auth.ts");
const { closeDatabasePool } = await import("../../api/_lib/db.ts");

test.after(async () => closeDatabasePool());

test("normal Google sign-in return paths are allowed and unsupported paths stay rejected", () => {
  const payload = {
    provider: "google",
    callbackURL: "/account",
    errorCallbackURL: "/sign-in",
  };

  assert.equal(payload.provider, "google");
  assert.equal(isAllowedAuthReturnPath(payload.callbackURL), true);
  assert.equal(isAllowedAuthReturnPath(payload.errorCallbackURL), true);
  assert.equal(isAllowedAuthReturnPath("/"), true, "Better Auth's default verification return must work");

  for (const unsupported of [
    "/not-allowlisted",
    "/?next=https://attacker.example",
    "/#https://attacker.example",
    "https://attacker.example",
    "//attacker.example",
    "/%2f%2fattacker.example",
    "/\\attacker.example",
  ]) {
    assert.equal(isAllowedAuthReturnPath(unsupported), false, `${unsupported} was accepted`);
  }
});
