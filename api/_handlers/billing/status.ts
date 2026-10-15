import type { IncomingMessage, ServerResponse } from "node:http";
import { getAccessSnapshot } from "../../_lib/entitlements.ts";
import { getDatabasePool } from "../../_lib/db.ts";
import { billingJson, handleBillingError, requireVerifiedUser } from "../../_lib/billing-http.ts";

import { isPremiumCheckoutAllowedForUser, parsePremiumCheckoutAccountAllowlist } from "../../_lib/billing.ts";

export default async function statusRoute(request: IncomingMessage, response: ServerResponse): Promise<void> {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    billingJson(response, 405, { error: { code: "method_not_allowed", message: "Use GET for this request." } });
    return;
  }
  try {
    const user = await requireVerifiedUser(request);
    const snapshot = await getAccessSnapshot(getDatabasePool(), user.id);
    billingJson(response, 200, { data: { ...snapshot, userId: user.id, checkoutEnabled: !snapshot.checkoutBlocked && isPremiumCheckoutAllowedForUser(user, {
      checkoutEnabled: process.env.PREMIUM_CHECKOUT_ENABLED === "true",
      checkoutAccountAllowlist: parsePremiumCheckoutAccountAllowlist(process.env.PREMIUM_CHECKOUT_ACCOUNT_ALLOWLIST),
    }) } });
  } catch (error) {
    handleBillingError(response, error);
  }
}
