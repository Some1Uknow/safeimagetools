import type { BatchTask } from "./types.ts";

export interface BatchCreditReceipt {
  operationId: string;
  itemId?: string;
  state: "reserved" | "consumed" | "released" | "settled" | "expired";
  maxCredits?: number;
  reservedCredits?: number;
  consumedCredits?: number;
  releasedCredits?: number;
  expiresAt?: string;
  reused?: boolean;
  consumed?: boolean;
}

class BatchCreditRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

async function postBatchCreditRequest(body: Record<string, unknown>): Promise<BatchCreditReceipt> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch("/api/batch/credits", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        const error = new BatchCreditRequestError(
          typeof payload?.error?.message === "string" ? payload.error.message : "Credit balance could not be checked. Try again.",
          response.status,
        );
        if (response.status < 500 || attempt === 2) throw error;
        lastError = error;
      } else if (payload?.data && typeof payload.data.operationId === "string") {
        return payload.data as BatchCreditReceipt;
      } else {
        lastError = new Error("Credit balance could not be checked. Try again.");
      }
    } catch (error) {
      if (error instanceof BatchCreditRequestError && error.status < 500) throw error;
      lastError = error;
    }
    if (attempt < 2) await new Promise((resolve) => window.setTimeout(resolve, 250 * (attempt + 1)));
  }
  throw lastError instanceof Error ? lastError : new Error("Credit balance could not be checked. Try again.");
}

export function reserveBatchCredits(operationId: string, task: BatchTask, fingerprint: string, billableItemIds: readonly string[]) {
  return postBatchCreditRequest({ action: "reserve", operationId, task, fingerprint, billableItemIds });
}

export function settleBatchCreditItem(operationId: string, itemId: string, success: boolean) {
  return postBatchCreditRequest({ action: "settle-item", operationId, itemId, success });
}

export function finishBatchCreditOperation(operationId: string) {
  return postBatchCreditRequest({ action: "finish", operationId });
}
