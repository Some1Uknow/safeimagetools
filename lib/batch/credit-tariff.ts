import { FREE_BATCH_MAX_FILES } from "./limits.ts";
import type { BatchItem } from "./types.ts";

export interface BatchCreditPlan {
  billableItemIds: string[];
  maxCredits: number;
  freeOrdinaryImages: number;
}

/** HEIC conversions are charged individually; the first-five allowance covers ordinary images. */
export function getBatchCreditPlan(items: readonly Pick<BatchItem, "id" | "format">[]): BatchCreditPlan {
  let ordinaryImages = 0;
  const billableItemIds: string[] = [];
  for (const item of items) {
    if (item.format === "heic") {
      billableItemIds.push(item.id);
      continue;
    }
    ordinaryImages += 1;
    if (ordinaryImages > FREE_BATCH_MAX_FILES) billableItemIds.push(item.id);
  }
  return {
    billableItemIds,
    maxCredits: billableItemIds.length,
    freeOrdinaryImages: Math.min(ordinaryImages, FREE_BATCH_MAX_FILES),
  };
}
