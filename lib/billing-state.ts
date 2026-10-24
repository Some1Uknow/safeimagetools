import { useCallback, useEffect, useSyncExternalStore } from "react";
import { authClient } from "./auth-client";

export interface BillingStatus {
  userId: string;
  purchasedCredits: number;
  aiCreditsRemaining: number;
  premiumActive: boolean;
  plan: "monthly" | "yearly" | null;
  paidThrough: string | null;
  renewalAt: string | null;
  cancelAtPeriodEnd: boolean;
  accessFresh: boolean;
  checkoutBlocked: boolean;
  checkoutEnabled: boolean;
  subscriptionState: string | null;
  usage: { total: number; used: number; reserved: number; remaining: number; resetsAt: string | null };
}
type Snapshot = { userId: string | null; data: BillingStatus | null; fetchedAt: number; refreshing: boolean; error: boolean };
const empty: Snapshot = { userId: null, data: null, fetchedAt: 0, refreshing: false, error: false };
const FRESH_MS = 30_000;
const SAVED_MS = 5 * 60_000;
const storageKey = "premium-billing-display-v1";
let snapshot = empty;
let request: { userId: string; controller: AbortController; promise: Promise<void> } | null = null;
let generation = 0;
let channel: BroadcastChannel | null = null;
const listeners = new Set<() => void>();
function emit(next: Snapshot) { snapshot = next; for (const listener of listeners) listener(); }
function clearSaved() { try { sessionStorage.removeItem(storageKey); } catch { /* Optional storage. */ } }
function valid(data: unknown, userId: string): data is BillingStatus {
  const row = data as BillingStatus | null;
  return Boolean(row && row.userId === userId && typeof row.premiumActive === "boolean" &&
    [null, "monthly", "yearly"].includes(row.plan) && typeof row.checkoutBlocked === "boolean" &&
    typeof row.checkoutEnabled === "boolean" && row.usage &&
    [row.aiCreditsRemaining, row.purchasedCredits, row.usage.total, row.usage.used, row.usage.reserved, row.usage.remaining].every(n => Number.isFinite(n) && n >= 0));
}
function activate(userId: string) {
  if (snapshot.userId === userId) return;
  generation++;
  request?.controller.abort(); request = null;
  let saved: Snapshot = { ...empty, userId };
  try {
    const parsed = JSON.parse(sessionStorage.getItem(storageKey) ?? "null");
    if (parsed && valid(parsed.data, userId) && Number.isFinite(parsed.fetchedAt) &&
      parsed.fetchedAt <= Date.now() && Date.now() - parsed.fetchedAt < SAVED_MS) {
      saved = { userId, data: parsed.data, fetchedAt: parsed.fetchedAt, refreshing: false, error: false };
    } else clearSaved();
  } catch { clearSaved(); }
  emit(saved);
}
export function clearBillingState(broadcast = true) {
  generation++;
  request?.controller.abort(); request = null;
  clearSaved(); emit(empty);
  if (broadcast) channel?.postMessage("account-changed");
}
export async function refreshBilling(userId: string, force = false): Promise<void> {
  activate(userId);
  if (request?.userId === userId) return request.promise;
  if (!force && snapshot.data && Date.now() - snapshot.fetchedAt < FRESH_MS) return;
  const currentGeneration = generation;
  const controller = new AbortController();
  emit({ ...snapshot, refreshing: true, error: false });
  const timeout = window.setTimeout(() => controller.abort(), 10_000);
  const promise = (async () => {
    try {
      const response = await fetch("/api/billing/status", { credentials: "same-origin", cache: "no-store", signal: controller.signal });
      const body = await response.json();
      if (!response.ok || !valid(body?.data, userId)) throw new Error("Billing unavailable");
      if (generation !== currentGeneration || snapshot.userId !== userId) return;
      const next = { userId, data: body.data, fetchedAt: Date.now(), refreshing: false, error: false };
      emit(next);
      try { sessionStorage.setItem(storageKey, JSON.stringify({ data: next.data, fetchedAt: next.fetchedAt })); } catch { /* Optional storage. */ }
    } catch {
      if (generation === currentGeneration && snapshot.userId === userId) emit({ ...snapshot, refreshing: false, error: true });
    } finally {
      window.clearTimeout(timeout);
      if (request?.controller === controller) request = null;
    }
  })();
  request = { userId, controller, promise };
  return promise;
}
function subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function useBillingState() {
  const session = authClient.useSession();
  const userId = session.data?.user.id ?? null;
  const state = useSyncExternalStore(subscribe, () => snapshot, () => empty);
  useEffect(() => {
    if (session.isPending || session.error) return;
    if (!userId) { if (snapshot.userId) clearBillingState(false); else clearSaved(); return; }
    void refreshBilling(userId);
  }, [session.isPending, session.error, userId, state.userId]);
  useEffect(() => {
    const focus = () => { if (userId) void refreshBilling(userId); };
    const accountChanged = () => { void session.refetch(); };
    window.addEventListener("focus", focus);
    window.addEventListener("pageshow", focus);
    window.addEventListener("premium-account-changed", accountChanged);
    if (!channel && typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel("premium-account-state");
      channel.onmessage = () => { clearBillingState(false); window.dispatchEvent(new Event("premium-account-changed")); };
    }
    return () => {
      window.removeEventListener("focus", focus); window.removeEventListener("pageshow", focus);
      window.removeEventListener("premium-account-changed", accountChanged);
    };
  }, [userId, session.refetch]);
  const refresh = useCallback(async () => {
    if (session.error || !userId) { await session.refetch(); return; }
    await refreshBilling(userId, true);
  }, [session.error, session.refetch, userId]);
  const matches = userId && state.userId === userId;
  return { session, data: matches ? state.data : null, loading: session.isPending || Boolean(userId && (!matches || !state.data) && !state.error),
    error: Boolean(session.error || (matches && state.error)), refreshing: Boolean(matches && state.refreshing),
    refresh };
}
