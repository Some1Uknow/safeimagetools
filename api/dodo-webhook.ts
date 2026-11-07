import { enqueueVerifiedBillingEvent } from "./_lib/billing-events.ts";
import { BillingError, getBillingProviderForWebhook } from "./_lib/billing.ts";
import { billingJson, handleBillingError } from "./_lib/billing-http.ts";
import type { IncomingMessage, ServerResponse } from "node:http";

export const config = { api: { bodyParser: false } };
const MAX_WEBHOOK_BYTES = 1024 * 1024;

async function readRawBody(request: IncomingMessage): Promise<string | null> {
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buffer.byteLength;
    if (total > MAX_WEBHOOK_BYTES) return null;
    chunks.push(buffer);
  }
  return Buffer.concat(chunks, total).toString("utf8");
}

export default async function handler(request: IncomingMessage, response: ServerResponse) {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    return billingJson(response, 405, { error: { code: "method_not_allowed", message: "Use POST for Dodo webhook events." } });
  }
  try {
    const rawBody = await readRawBody(request);
    if (rawBody === null) {
      return billingJson(response, 413, { error: { code: "webhook_too_large", message: "Webhook payload is too large." } });
    }
    const webhookHeaders: Record<string, string> = {};
    for (const name of ["webhook-id", "webhook-signature", "webhook-timestamp"]) {
      const value = request.headers[name];
      if (typeof value === "string") webhookHeaders[name] = value;
    }
    if (Object.keys(webhookHeaders).length !== 3 || !webhookHeaders["webhook-id"]) {
      return billingJson(response, 401, { error: { code: "invalid_webhook", message: "Webhook signature verification failed." } });
    }
    const verifier = getBillingProviderForWebhook();
    let event: Record<string, unknown>;
    try {
      event = verifier.webhooks.unwrap(rawBody, { headers: webhookHeaders }) as unknown as Record<string, unknown>;
    } catch {
      return billingJson(response, 401, { error: { code: "invalid_webhook", message: "Webhook signature verification failed." } });
    }
    const expectedBusinessId = process.env.DODO_BUSINESS_ID;
    if (!expectedBusinessId || event.business_id !== expectedBusinessId) {
      return billingJson(response, 200, { received: true });
    }
    const eventData = event.data && typeof event.data === "object" && !Array.isArray(event.data)
      ? event.data as Record<string, unknown>
      : {};
    const eventType = typeof event.type === "string" ? event.type : "";
    if (process.env.SPONSOR_RUNTIME_ENABLED === "true") {
      const { enqueueSponsorEvent } = await import("./_lib/sponsorship/billing.ts");
      const { getDatabasePool } = await import("./_lib/db.ts");
      if (await enqueueSponsorEvent(getDatabasePool(), webhookHeaders["webhook-id"], eventType, eventData)) {
        return billingJson(response, 200, { received: true, queued: true });
      }
    }
    const billingQueued = await enqueueVerifiedBillingEvent({
      webhookId: webhookHeaders["webhook-id"],
      event: {
        business_id: expectedBusinessId,
        type: eventType,
        timestamp: typeof event.timestamp === "string" ? event.timestamp : undefined,
        data: eventData,
      },
      expectedBusinessId,
      eventTimestamp: typeof event.timestamp === "string" ? event.timestamp : undefined,
    });

    return billingJson(response, 200, { received: true, queued: billingQueued.accepted });
  } catch (error) {
    if (error instanceof BillingError) return handleBillingError(response, error);
    return billingJson(response, 503, { error: { code: "webhook_unavailable", message: "Webhook receipt is temporarily unavailable." } });
  }
}
