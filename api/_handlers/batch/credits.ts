import type { IncomingMessage, ServerResponse } from "node:http";
import { BillingError } from "../../_lib/billing.ts";
import { runInTransaction } from "../../_lib/db.ts";
import { finishBatchCreditOperation, reserveBatchCredits, settleBatchCreditItem, type PaidBatchTask } from "../../_lib/batch-credits.ts";
import { billingBodyObject, billingJson, handleBillingError, readJsonBody, requireExactOrigin, requireVerifiedUser } from "../../_lib/billing-http.ts";

export const config = { api: { bodyParser: false } };

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const ITEM_ID = /^[A-Za-z0-9._:-]{1,80}$/;
const TASKS = new Set<PaidBatchTask>(["resize", "compress", "convert", "crop", "watermark"]);

function exactKeys(value: Record<string, unknown>, keys: readonly string[]) {
  return Object.keys(value).length === keys.length && keys.every((key) => Object.hasOwn(value, key));
}

export default async function batchCreditsRoute(request: IncomingMessage, response: ServerResponse): Promise<void> {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    billingJson(response, 405, { error: { code: "method_not_allowed", message: "Use POST for this request." } });
    return;
  }
  try {
    requireExactOrigin(request);
    const user = await requireVerifiedUser(request);
    if (!user.emailVerified) throw new BillingError(403, "email_verification_required", "Verify your account before using credits for a batch.");
    const body = billingBodyObject(await readJsonBody(request));
    if (!body || typeof body.action !== "string" || typeof body.operationId !== "string" || !UUID_V4.test(body.operationId)) {
      throw new BillingError(400, "invalid_batch_credit_request", "A valid batch credit request is required.");
    }
    const operationId = body.operationId.toLowerCase();
    if (body.action === "reserve") {
      if (!exactKeys(body, ["action", "operationId", "task", "fingerprint", "billableItemIds"]) || typeof body.task !== "string" || !TASKS.has(body.task as PaidBatchTask) ||
          typeof body.fingerprint !== "string" || !/^[0-9a-f]{64}$/.test(body.fingerprint) ||
          !Array.isArray(body.billableItemIds) || body.billableItemIds.some((id) => typeof id !== "string" || !ITEM_ID.test(id))) {
        throw new BillingError(400, "invalid_batch_credit_request", "Choose valid batch items and try again.");
      }
      const data = await runInTransaction((client) => reserveBatchCredits(client, user.id, operationId, body.task as PaidBatchTask, body.fingerprint as string, body.billableItemIds as string[]));
      billingJson(response, 200, { data });
      return;
    }

    if (body.action === "settle-item") {
      if (!exactKeys(body, ["action", "operationId", "itemId", "success"]) || typeof body.itemId !== "string" || !ITEM_ID.test(body.itemId) || typeof body.success !== "boolean") {
        throw new BillingError(400, "invalid_batch_credit_request", "A valid completed batch item is required.");
      }
      const data = await runInTransaction((client) => settleBatchCreditItem(client, user.id, operationId, body.itemId as string, body.success as boolean));
      if (data.blocked) {
        billingJson(response, 409, { error: { code: "credit_grant_blocked", message: "This credit grant is under review. The image was not made available." }, data });
        return;
      }
      billingJson(response, 200, { data });
      return;
    }

    if (body.action === "finish") {
      if (!exactKeys(body, ["action", "operationId"])) throw new BillingError(400, "invalid_batch_credit_request", "A valid batch completion is required.");
      const data = await runInTransaction((client) => finishBatchCreditOperation(client, user.id, operationId));
      billingJson(response, 200, { data });
      return;
    }

    throw new BillingError(400, "invalid_batch_credit_action", "This batch credit action is not supported.");
  } catch (error) {
    handleBillingError(response, error);
  }
}
