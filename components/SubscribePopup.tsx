import { useEffect, useRef, useState } from "react";
import AuthForm from "./auth/AuthForm";
import { useBillingState, clearBillingState } from "@/lib/billing-state";
import { readPremiumFlow, notifyPremiumFlow, validatedCheckoutUrl, type PremiumFlow } from "@/lib/premium-flow";
import { trackPremium } from "@/lib/premium-analytics";
import { checkoutErrorMessage } from "@/lib/premium-messages";
import { CREDIT_PACKS, isCreditPack, formatOfferPrice } from "@/lib/premium-pricing";

export default function SubscribePopup() {
  const billing = useBillingState();
  const [flow, setFlow] = useState<PremiumFlow | null>(null);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("");
  const [retry, setRetry] = useState(0);
  const started = useRef(false);
  const authTracked = useRef(false);
  const completed = useRef(false);
  useEffect(() => {
    const intent = readPremiumFlow(new URL(window.location.href).searchParams.get("flow"));
    setFlow(intent); setReady(true);
    if (intent) { try { sessionStorage.setItem("premium-active-flow", intent.id); } catch { /* Read from URL on this page. */ } }
  }, []);
  const user = billing.session.data?.user;
  useEffect(() => {
    if (!flow || billing.session.isPending || billing.session.error) return;
    if (!user) {
      if (!authTracked.current) { trackPremium("checkout_auth_opened", flow, { plan: flow.plan, flow_id: flow.id }); authTracked.current = true; }
      return;
    }
    if (!user.emailVerified || started.current) return;
    started.current = true;
    let active = true;
    const run = async () => {
      setMessage("Opening secure checkout…");
      try {
        // Always check the current server state after authentication, even if a snapshot exists.
        const status = await fetch("/api/billing/status", { credentials: "same-origin", cache: "no-store" });
        const snapshot = await status.json();
        if (!status.ok || !snapshot?.data) throw new Error("We can’t check your plan right now. Try again.");
        if (!active) return;
        if (!completed.current) {
          await trackPremium("checkout_auth_completed", flow, { plan: flow.plan, flow_id: flow.id });
          notifyPremiumFlow(flow, "authenticated"); completed.current = true;
        }
        if (snapshot.data.premiumActive && ["monthly","yearly"].includes(flow.plan)) {
          clearBillingState(); notifyPremiumFlow(flow, "confirmed"); setMessage("Premium is already active. You can return to your images."); window.close(); return;
        }
        if (snapshot.data.checkoutBlocked && ["monthly","yearly"].includes(flow.plan)) throw new Error("You already have a plan. Manage it from your account.");
        if (snapshot.data.checkoutEnabled !== true) { trackPremium("checkout_unavailable", flow, { plan: flow.plan }); throw new Error("Checkout is temporarily unavailable. Try again shortly."); }
        await trackPremium("checkout_started", flow, { plan: flow.plan, flow_id: flow.id });
        const response = await fetch("/api/billing/checkout", { method: "POST", credentials: "same-origin", cache: "no-store", headers: { "Content-Type": "application/json", "Idempotency-Key": flow.id }, body: JSON.stringify({ plan: flow.plan }) });
        const body = await response.json();
        if (!response.ok) throw new Error(checkoutErrorMessage(body));
        const url = validatedCheckoutUrl(body?.data?.checkoutUrl);
        if (!active) return;
        await trackPremium("checkout_opened", flow, { plan: flow.plan, flow_id: flow.id });
        window.location.assign(url);
      } catch (error) {
        if (!active) return;
        trackPremium("checkout_failed", flow, { plan: flow.plan, reason_code: "checkout_request_failed" });
        setMessage(error instanceof Error && !(error instanceof TypeError) && error.message !== "invalid_checkout_url" ? error.message : "We couldn’t open checkout. Try again.");
        started.current = false;
      }
    };
    void run();
    return () => { active = false; started.current = false; };
  }, [flow, user?.id, user?.emailVerified, billing.session.isPending, billing.session.error, retry]);
  if (!ready) return <p className="p-8" role="status">Loading checkout…</p>;
  if (!flow) return <section className="mx-auto max-w-md p-8"><h1 className="text-2xl font-semibold">Choose your offer again</h1><p className="mt-4">This checkout window has expired.</p><a href="/pricing" className="mt-6 inline-block underline">View pricing</a></section>;
  return <div className="min-h-dvh bg-white text-[#172554]">
    <div className="border-b border-[#dce4f0] bg-[#f5f8fc] px-6 py-4 text-sm"><p className="font-semibold">SafeImageTools · {flow.plan === "yearly" ? "Yearly Premium" : flow.plan === "monthly" ? "Monthly Premium" : flow.plan === "max" ? "One-Time Max" : "One-Time Starter"}</p><p className="mt-1 text-[#5b6472]">{formatOfferPrice(flow.plan)} {flow.plan === "yearly" ? "/ year" : flow.plan === "monthly" ? "/ month" : "one time"} · Secure checkout</p><p className="mt-1 text-xs text-[#5b6472]">{isCreditPack(flow.plan) ? `${CREDIT_PACKS[flow.plan].credits} credits. Never expire. No subscription.` : "200 credits refreshed monthly, including with yearly billing. Use credits for HD background results, bulk background removal and batch processing."}</p></div>
    {billing.session.isPending ? <p role="status" className="p-8">Checking your account…</p> : !user ? <div className="[&_aside]:hidden [&_section]:block [&_section>div]:min-h-0 [&_section>div]:px-7 [&_section>div]:py-8"><AuthForm mode="sign-in" /><p className="px-7 pb-8 text-sm leading-6 text-[#5b6472]">New here? Continue with Google to create your account. Checkout opens automatically after sign-in.</p></div> : <section className="mx-auto max-w-md px-7 py-12"><h1 className="text-2xl font-semibold">{user.emailVerified ? "Continue to payment" : "Verify your email"}</h1><p role="status" className="mt-4 leading-7 text-[#5b6472]">{user.emailVerified ? message : "Open the verification link in your inbox, then check again here."}</p><button onClick={() => { void billing.session.refetch(); setRetry(value => value + 1); }} className="mt-6 min-h-12 rounded-xl border border-[#dce4f0] px-5 font-semibold">Try again</button><a href="/account" className="ml-5 underline">Your account</a></section>}
  </div>;
}
