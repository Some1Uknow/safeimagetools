import { PREMIUM_PLANS } from "../../lib/premium-pricing.ts";

/** Server-only, owner-scoped live acceptance coupon. No browser-supplied discounts. */
export interface OwnerTestDiscount {
  userId: string;
  code: string;
  discountId: string;
}

export function readOwnerTestDiscount(value: string | undefined): OwnerTestDiscount | undefined {
  if (!value) return undefined;
  const data: unknown = JSON.parse(value);
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("owner_test_discount_invalid");
  const config = data as Record<string, unknown>;
  if (Object.keys(config).sort().join(",") !== "code,discountId,userId" ||
      ![config.userId, config.code, config.discountId].every(v => typeof v === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(v)) ||
      config.userId === "*") throw new Error("owner_test_discount_invalid");
  return config as unknown as OwnerTestDiscount;
}

export function ownerDiscountForCheckout(config: OwnerTestDiscount | undefined, userId: string, plan: string): { discount_code?: string } {
  return config && config.userId === userId && plan === "monthly" ? { discount_code: config.code } : {};
}

export function isApprovedSubscriptionPrice(
  subscription: Record<string, unknown>, plan: "monthly" | "yearly", userId: string, config?: OwnerTestDiscount,
): boolean {
  if (subscription.recurring_pre_tax_amount === PREMIUM_PLANS[plan].amountCents) return true;
  if (!config || plan !== "monthly" || config.userId !== userId || subscription.recurring_pre_tax_amount !== 0) return false;
  const discounts = Array.isArray(subscription.discounts) ? subscription.discounts : [];
  const ids = discounts.map(d => d && typeof d === "object" ? (d as Record<string, unknown>).discount_id : null);
  if (!ids.length && typeof subscription.discount_id === "string") ids.push(subscription.discount_id);
  return ids.length === 1 && ids[0] === config.discountId;
}
