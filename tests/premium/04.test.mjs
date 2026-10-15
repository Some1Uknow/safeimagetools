import assert from "node:assert/strict";
import test from "node:test";
import { PREMIUM_PLANS, formatPremiumMonthlyEquivalent, formatPremiumPrice } from "../../lib/premium-pricing.ts";

test("Premium prices share the validated plan configuration used by checkout", () => {
  assert.deepEqual(PREMIUM_PLANS.monthly, {
    amountCents: 199,
    currency: "USD",
    interval: "month",
    label: "$1.99 monthly",
  });
  assert.equal(PREMIUM_PLANS.yearly.amountCents, 1999);
  assert.equal(PREMIUM_PLANS.yearly.savingsPercent, 16.3);
  assert.equal(formatPremiumPrice("monthly"), "$1.99");
  assert.equal(formatPremiumPrice("yearly"), "$19.99");
  assert.equal(formatPremiumMonthlyEquivalent(), "$1.67");
});
