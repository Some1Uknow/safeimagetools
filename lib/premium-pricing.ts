// Dodo total contract term is separate from monthly/yearly payment frequency.
export const PREMIUM_SUBSCRIPTION_TERM = Object.freeze({ count: 10, interval: "Year" as const });

export const PREMIUM_PLANS = Object.freeze({
  monthly: {
    amountCents: 199,
    currency: "USD",
    interval: "month",
    label: "$1.99 monthly",
  },
  yearly: {
    amountCents: 1_999,
    currency: "USD",
    interval: "year",
    label: "$19.99 yearly",
    monthlyEquivalentCents: 167,
    savingsPercent: 16.3,
  },
});

// Stable LIVE contracts. TEST products must be configured separately, never reused live.
export const LIVE_SUBSCRIPTION_PRODUCT_IDS = Object.freeze({
  monthly: "pdt_0NpoLbvINZxc7lS4PrBvN",
  yearly: "pdt_0NpoLbx5OfAvS12SNPj1g",
});
export const PREMIUM_MONTHLY_CREDITS = 200;

export type PremiumPlan = keyof typeof PREMIUM_PLANS;

export function formatPremiumPrice(plan: PremiumPlan): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: PREMIUM_PLANS[plan].currency,
    minimumFractionDigits: 2,
  }).format(PREMIUM_PLANS[plan].amountCents / 100);
}

export function formatPremiumMonthlyEquivalent(): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: PREMIUM_PLANS.yearly.currency,
    minimumFractionDigits: 2,
  }).format(PREMIUM_PLANS.yearly.monthlyEquivalentCents / 100);
}

export const CREDIT_PACKS = Object.freeze({
  starter: { amountCents: 99, credits: 10, label: "Starter" },
  max: { amountCents: 399, credits: 75, label: "Max" },
});
export type CheckoutOffer = PremiumPlan | keyof typeof CREDIT_PACKS;
export function isCreditPack(offer: string): offer is keyof typeof CREDIT_PACKS {
  return offer === "starter" || offer === "max";
}
export function formatOfferPrice(offer: CheckoutOffer): string {
  return isCreditPack(offer) ? `$${(CREDIT_PACKS[offer].amountCents / 100).toFixed(2)}` : formatPremiumPrice(offer);
}
