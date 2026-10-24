import { captureAnalyticsEvent } from "./analytics";
import type { AnalyticsEvent, AnalyticsProperties } from "./analytics";
import type { CheckoutOffer } from "./premium-pricing";

export type PaywallSource = NonNullable<AnalyticsProperties["paywall_source"]>;
export interface PaywallContext {
  source: PaywallSource;
  surface?: NonNullable<AnalyticsProperties["paywall_surface"]>;
  toolId?: string;
}

export function trackPremium(event: AnalyticsEvent, context: PaywallContext, properties: Pick<AnalyticsProperties, "plan" | "auth_state" | "flow_id" | "duration_ms" | "reason_code" | "result"> = {}) {
  const pending = captureAnalyticsEvent(event, {
    paywall_source: context.source,
    paywall_surface: context.surface ?? "dialog",
    ...(context.toolId ? { tool_id: context.toolId, canonical_slug: `/${context.toolId}` } : {}),
    ...properties,
  }, true);
  // Analytics must never hold up checkout when its script is blocked or slow.
  return Promise.race([pending, new Promise<void>(resolve => setTimeout(resolve, 500))]);
}

export function trackSubscriptionConfirmed(attemptId: string, plan?: CheckoutOffer, context?: PaywallContext) {
  // Confirmation comes from the server; redirects and popup messages never call this alone.
  try {
    const key = `premium-confirmed:${attemptId}`;
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, "1");
  } catch { /* A storage-blocked browser still reports this page's confirmation once. */ }
  return captureAnalyticsEvent("subscription_confirmed", { ...(plan ? { plan } : {}), ...(context ? {paywall_source: context.source, paywall_surface: "popup"} : {}), result: "success" }, true);
}
