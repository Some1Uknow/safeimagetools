import type { IncomingMessage, ServerResponse } from "node:http";
import { fromNodeHeaders } from "better-auth/node";
import { CREDIT_PACKS, PREMIUM_PLANS } from "../../../lib/premium-pricing.ts";
import { auth } from "../../_lib/auth.ts";
import { billingJson } from "../../_lib/billing-http.ts";
import { isPremiumCheckoutAllowedForUser, parsePremiumCheckoutAccountAllowlist } from "../../_lib/billing.ts";

export default async function plansRoute(request: IncomingMessage, response: ServerResponse): Promise<void> {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    billingJson(response, 405, { error: { code: "method_not_allowed", message: "Use GET for this request." } });
    return;
  }
  let user: { id: string; emailVerified: boolean } | null = null;
  try {
    const session = request.headers.cookie ? await auth.api.getSession({ headers: fromNodeHeaders(request.headers) }) : null;
    if (session) user = { id: session.user.id, emailVerified: session.user.emailVerified };
  } catch {
    // Pricing remains readable during an auth/database outage; checkout stays hidden.
  }
  billingJson(response, 200, {
    data: {
      plans: PREMIUM_PLANS,
      creditPacks: CREDIT_PACKS,
      checkoutEnabled: isPremiumCheckoutAllowedForUser(user, {
        checkoutEnabled: process.env.PREMIUM_CHECKOUT_ENABLED === "true",
        checkoutAccountAllowlist: parsePremiumCheckoutAccountAllowlist(process.env.PREMIUM_CHECKOUT_ACCOUNT_ALLOWLIST),
      }),
      currency: "USD",
      taxCalculatedAtCheckout: true,
    },
  });
}
