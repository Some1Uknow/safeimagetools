import type { IncomingMessage, ServerResponse } from "node:http";
import { BillingError, getBillingService } from "../../_lib/billing.ts";
import { billingJson, handleBillingError, requireVerifiedUser } from "../../_lib/billing-http.ts";

export default async function checkoutStatusRoute(request: IncomingMessage, response: ServerResponse): Promise<void> {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    billingJson(response, 405, { error: { code: "method_not_allowed", message: "Use GET for this request." } });
    return;
  }
  try {
    const user = await requireVerifiedUser(request);
    const url = new URL(request.url ?? "/", process.env.PREMIUM_SITE_ORIGIN ?? "http://127.0.0.1");
    if ([...url.searchParams.keys()].some((key) => key !== "attemptId") || url.searchParams.getAll("attemptId").length !== 1) {
      throw new BillingError(400, "invalid_checkout_attempt", "This checkout reference is invalid.");
    }
    const result = await getBillingService().checkoutStatus(user.id, url.searchParams.get("attemptId"));
    billingJson(response, 200, { data: result });
  } catch (error) {
    handleBillingError(response, error);
  }
}
