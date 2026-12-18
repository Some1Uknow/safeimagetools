import assert from "node:assert/strict";
import test from "node:test";
import { getSearchConsoleAccessToken } from "../../scripts/seo/auth.mjs";

const env = { GSC_CLIENT_ID: "test", GSC_CLIENT_SECRET: "test", GSC_REFRESH_TOKEN: "test" };
for (const [code, hint] of [["invalid_grant", "GSC_REFRESH_TOKEN"], ["invalid_client", "GSC_CLIENT_ID"], ["other", "HTTP 400"]]) {
  test("Search Console gives safe recovery guidance for " + code, async () => {
    const fetchImpl = async () => Response.json({
      error: code, error_description: "sensitive-response",
    }, { status: 400 });
    await assert.rejects(getSearchConsoleAccessToken({ env, fetchImpl }), error => {
      assert.ok(error.message.includes(hint));
      assert.doesNotMatch(error.message, /sensitive-response/);
      return true;
    });
  });
}
