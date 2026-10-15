import type { IncomingMessage, ServerResponse } from "node:http";
import { BillingError, getBillingService } from "../../_lib/billing.ts";
import {
  billingBodyObject,
  billingJson,
  handleBillingError,
  readJsonBody,
  requireExactOrigin,
  requireVerifiedUser,
} from "../../_lib/billing-http.ts";

export const config = { api: { bodyParser: false } };

export default async function checkoutRoute(request: IncomingMessage, response: ServerResponse): Promise<void> {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    billingJson(response, 405, { error: { code: "method_not_allowed", message: "Use POST for this request." } });
    return;
  }
  try {
    requireExactOrigin(request);
    const user = await requireVerifiedUser(request);
    const body = billingBodyObject(await readJsonBody(request));
    if (!body || Object.keys(body).length !== 1 || typeof body.plan !== "string") {
      throw new BillingError(400, "invalid_checkout_body", "Choose one approved Premium plan.");
    }
    const rawIdempotencyKey = request.headers["idempotency-key"];
    const idempotencyKey = Array.isArray(rawIdempotencyKey) ? undefined : rawIdempotencyKey;
    const result = await getBillingService().checkout(user, body.plan, idempotencyKey);
    billingJson(response, 200, { data: result });
  } catch (error) {
    handleBillingError(response, error);
  }
}
