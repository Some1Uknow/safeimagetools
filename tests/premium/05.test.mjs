import assert from "node:assert/strict";
import { test } from "node:test";
import { getPremiumBillingConfig, isPremiumCheckoutAllowedForUser } from "../../api/_lib/billing.ts";
import { getImageRuntimeConfig, isStagingImageTester } from "../../api/_lib/image-config.ts";

test("public staging computation accepts exact verified testers only", () => {
  const env = { PREMIUM_DEPLOYMENT_ENVIRONMENT: "staging", PREMIUM_CHECKOUT_ACCOUNT_ALLOWLIST: "user-allowed,user-second" };
  assert.equal(isStagingImageTester("user-allowed", true, env), true);
  assert.equal(isStagingImageTester("user-other", true, env), false);
  assert.equal(isStagingImageTester("user-allowed", false, env), false);
  assert.equal(isStagingImageTester(null, false, env), false);
  assert.equal(isStagingImageTester("user-other", true, { ...env, PREMIUM_CHECKOUT_ACCOUNT_ALLOWLIST: "*" }), false);
  assert.equal(isStagingImageTester(null, false, {}), true);
});

test("Premium specification 05 keeps rollout and image budgets fail-closed", async (t) => {
  await t.test("checkout requires the server flag, a verified session, and an exact account allowlist", () => {
    const base = {
      DODO_PAYMENTS_ENVIRONMENT: "test_mode",
      DODO_BUSINESS_ID: "biz_test",
      DODO_PREMIUM_MONTHLY_PRODUCT_ID: "pdt_monthly_test",
      DODO_PREMIUM_YEARLY_PRODUCT_ID: "pdt_yearly_test",
      PREMIUM_SITE_ORIGIN: "https://safeimagetools.com",
      PREMIUM_CHECKOUT_ENABLED: "true",
      PREMIUM_CHECKOUT_ACCOUNT_ALLOWLIST: " user-allowed, user-second,user-allowed ",
      DODO_PAYMENTS_API_KEY: "never-return-this-server-secret",
    };
    const config = getPremiumBillingConfig(base);
    assert.deepEqual(config.checkoutAccountAllowlist, ["user-allowed", "user-second"]);
    assert.equal(isPremiumCheckoutAllowedForUser({ id: "user-allowed", emailVerified: true }, config), true);
    assert.equal(isPremiumCheckoutAllowedForUser({ id: "user-second", emailVerified: false }, config), false);
    assert.equal(isPremiumCheckoutAllowedForUser({ id: "user-other", emailVerified: true }, config), false);
    assert.equal(isPremiumCheckoutAllowedForUser(null, config), false);
    assert.equal(JSON.stringify(config).includes("never-return-this-server-secret"), false);

    const disabled = getPremiumBillingConfig({ ...base, PREMIUM_CHECKOUT_ENABLED: "false", PREMIUM_CHECKOUT_ACCOUNT_ALLOWLIST: "*" });
    assert.equal(isPremiumCheckoutAllowedForUser({ id: "user-allowed", emailVerified: true }, disabled), false);
    const closedByDefault = getPremiumBillingConfig({ ...base, PREMIUM_CHECKOUT_ENABLED: undefined, PREMIUM_CHECKOUT_ACCOUNT_ALLOWLIST: "" });
    assert.equal(isPremiumCheckoutAllowedForUser({ id: "user-allowed", emailVerified: true }, closedByDefault), false);
  });

  await t.test("image processing stays disabled without explicit rates and the processing flag", () => {
    const base = {
      NODE_ENV: "production",
      PREMIUM_SITE_ORIGIN: "https://safeimagetools.com",
      IMAGE_JOB_RESERVATION_USD_MICRO: "10000",
      IMAGE_RENDER_RESERVATION_USD_MICRO: "10000",
      IMAGE_CPU_USD_MICRO_PER_SECOND: "8",
      IMAGE_STORAGE_USD_MICRO_PER_MIB: "1",
      IMAGE_EGRESS_USD_MICRO_PER_MIB: "50",
      DODO_PAYMENTS_API_KEY: "never-return-this-server-secret",
    };
    assert.throws(() => getImageRuntimeConfig({ ...base, IMAGE_EGRESS_USD_MICRO_PER_MIB: undefined }), /image_cost_configuration_unavailable/);
    const disabled = getImageRuntimeConfig(base);
    assert.equal(disabled.processingEnabled, false);
    const enabled = getImageRuntimeConfig({ ...base, PREMIUM_IMAGE_PROCESSING_ENABLED: "true" });
    assert.equal(enabled.processingEnabled, true);
    assert.equal(JSON.stringify(enabled).includes("never-return-this-server-secret"), false);
  });
});
