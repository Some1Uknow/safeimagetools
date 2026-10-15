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

export default async function portalRoute(request: IncomingMessage, response: ServerResponse): Promise<void> {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    billingJson(response, 405, { error: { code: "method_not_allowed", message: "Use POST for this request." } });
    return;
  }
  try {
    requireExactOrigin(request);
    const user = await requireVerifiedUser(request);
    const body = billingBodyObject(await readJsonBody(request, true));
    if (!body || Object.keys(body).length !== 0) {
      throw new BillingError(400, "invalid_portal_body", "The portal request body must be empty.");
    }
    billingJson(response, 200, { data: await getBillingService().portal(user) });
  } catch (error) {
    handleBillingError(response, error);
  }
}
