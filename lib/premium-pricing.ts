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
