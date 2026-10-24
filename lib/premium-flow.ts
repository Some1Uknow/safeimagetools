import type { CheckoutOffer } from "./premium-pricing";
import type { PaywallContext } from "./premium-analytics";

export const FLOW_TTL_MS = 20 * 60_000;
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export interface PremiumFlow extends PaywallContext { id: string; plan: CheckoutOffer; createdAt: number }
const prefix = "premium-flow:";
export function parsePremiumFlow(value: string | null, now = Date.now()): PremiumFlow | null {
  try {
    const flow = JSON.parse(value ?? "null");
    if (!flow || !UUID_PATTERN.test(flow.id) || !["monthly", "yearly", "starter", "max"].includes(flow.plan) || !["pricing", "portrait_hd", "batch_heic", "batch_limit"].includes(flow.source) || !Number.isFinite(flow.createdAt) || flow.createdAt > now + 5000 || now - flow.createdAt > FLOW_TTL_MS) return null;
    return { id: flow.id, plan: flow.plan, source: flow.source, surface: "popup", createdAt: flow.createdAt, ...(typeof flow.toolId === "string" && /^[a-z0-9-]{1,80}$/.test(flow.toolId) ? { toolId: flow.toolId } : {}) };
  } catch { return null; }
}
export function readPremiumFlow(id: string | null): PremiumFlow | null {
  if (!id || !UUID_PATTERN.test(id)) return null;
  try { const flow = parsePremiumFlow(localStorage.getItem(prefix + id)); return flow?.id === id ? flow : null; } catch { return null; }
}
export function currentPremiumFlow(): PremiumFlow | null {
  try { return readPremiumFlow(sessionStorage.getItem("premium-active-flow")); } catch { return null; }
}
export function savePremiumFlow(flow: PremiumFlow) {
  // No image, account, or payment identifiers are stored in the intent.
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const key = localStorage.key(i);
    if (key?.startsWith(prefix) && !parsePremiumFlow(localStorage.getItem(key))) localStorage.removeItem(key);
  }
  localStorage.setItem(prefix + flow.id, JSON.stringify(flow));
}
export function notifyPremiumFlow(flow: PremiumFlow, state: "authenticated" | "confirmed" | "cancelled") {
  const value = { id: flow.id, state, at: Date.now() };
  try { localStorage.setItem("premium-flow-update", JSON.stringify(value)); } catch { /* Focus also refreshes billing. */ }
  try { const channel = new BroadcastChannel("premium-flow"); channel.postMessage(value); channel.close(); } catch { /* Storage is the fallback. */ }
}
export function validatedCheckoutUrl(value: unknown): string {
  if (typeof value !== "string") throw new Error("invalid_checkout_url");
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password || url.port || !["checkout.dodopayments.com", "test.checkout.dodopayments.com"].includes(url.hostname)) throw new Error("invalid_checkout_url");
  return url.href;
}
