import { useEffect, useRef, useState } from "react";
import { clearBillingState } from "./billing-state";
import { trackPremium, type PaywallContext } from "./premium-analytics";
import { readPremiumFlow, savePremiumFlow, UUID_PATTERN, type PremiumFlow } from "./premium-flow";
import type { CheckoutOffer } from "./premium-pricing";

export function usePremiumCheckout(context: PaywallContext, signedIn: boolean, onComplete?: () => void | Promise<void>) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const flowRef = useRef<PremiumFlow | null>(null);
  const seen = useRef("");
  const popupRef = useRef<Window | null>(null);
  const completeRef = useRef(onComplete);
  completeRef.current = onComplete;
  useEffect(() => {
    const sync = (value: unknown) => {
      if (!value || typeof value !== "object") return;
      const data = value as { id?: string; state?: string };
      if (!data.id || !UUID_PATTERN.test(data.id) || data.id !== flowRef.current?.id || !["authenticated", "confirmed", "cancelled"].includes(data.state ?? "")) return;
      const key = `${data.id}:${data.state}`;
      if (seen.current === key) return;
      seen.current = key;
      // A notification only triggers a server refresh. It never grants Premium.
      clearBillingState(false);
      window.dispatchEvent(new Event("premium-account-changed"));
      if (data.state === "confirmed") {
        const confirmedFlowId = data.id;
        setBusy(false);
        setMessage("Refreshing your balance…");
        flowRef.current = null;
        const clearConfirmation = () => {
          if (!flowRef.current || flowRef.current.id !== confirmedFlowId) setMessage("");
        };
        try {
          const completion = completeRef.current?.();
          if (completion && typeof completion.then === "function") void completion.then(clearConfirmation, clearConfirmation);
          else window.setTimeout(clearConfirmation, 3000);
        } catch {
          clearConfirmation();
        }
      }
      if (data.state === "cancelled") { setBusy(false); setMessage("Checkout was cancelled. Your images are still here."); flowRef.current = null; }
    };
    const storage = (event: StorageEvent) => { if (event.key === "premium-flow-update") { try { sync(JSON.parse(event.newValue ?? "null")); } catch { /* Ignore unrelated data. */ } } };
    let channel: BroadcastChannel | undefined;
    try { channel = new BroadcastChannel("premium-flow"); channel.onmessage = event => sync(event.data); } catch { /* Storage fallback. */ }
    window.addEventListener("storage", storage);
    const timer = window.setInterval(() => {
      if (popupRef.current?.closed && flowRef.current) {
        popupRef.current = null;
        setBusy(false);
        setMessage("If checkout is still open, finish there. Otherwise, choose your offer again to continue.");
        window.dispatchEvent(new Event("premium-account-changed"));
      }
    }, 1000);
    return () => { window.removeEventListener("storage", storage); channel?.close(); window.clearInterval(timer); };
  }, []);
  const start = (plan: CheckoutOffer) => {
    trackPremium("subscribe_clicked", context, { plan, auth_state: signedIn ? "signed_in" : "signed_out" });
    try {
      const existing = flowRef.current && readPremiumFlow(flowRef.current.id);
      const flow: PremiumFlow = existing?.plan === plan ? existing : { ...context, id: crypto.randomUUID(), plan, createdAt: Date.now() };
      savePremiumFlow(flow);
      flowRef.current = flow;
      const popup = window.open(`/subscribe?flow=${flow.id}`, `premium_${flow.id}`, "popup=yes,width=540,height=760,resizable=yes,scrollbars=yes");
      if (!popup) { trackPremium("checkout_popup_blocked", context, { plan }); setMessage("Allow popups for this site, then choose your offer again."); setBusy(false); return; }
      popupRef.current = popup;
      popup.focus();
      setBusy(true);
      setMessage("Complete sign-in and payment in the checkout window. Keep this tab open.");
    } catch { setBusy(false); setMessage("Enable browser storage and popups to continue with secure checkout."); }
  };
  return { start, busy, message };
}
