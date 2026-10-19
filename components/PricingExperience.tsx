import { useEffect, useState } from "react";
import { useBillingState } from "@/lib/billing-state";
import BillingSummary from "./auth/BillingSummary";
import { newImageOperationId } from "@/lib/image-client";
import { formatPremiumMonthlyEquivalent, formatPremiumPrice, PREMIUM_PLANS, type PremiumPlan } from "@/lib/premium-pricing";

import { checkoutErrorMessage } from "@/lib/premium-messages";

import PremiumBenefits from "./PremiumBenefits";

export default function PricingExperience() {
  const billing = useBillingState();
  const session = billing.session;
  const subscribed = Boolean(billing.data?.premiumActive || billing.data?.checkoutBlocked);
  const personalizedPending = session.isPending || Boolean(session.data?.user && !billing.data && !billing.error);
  const [plan, setPlan] = useState<PremiumPlan>("yearly");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [cancelled, setCancelled] = useState(false);

  useEffect(() => {
    try { const saved = sessionStorage.getItem("premium-plan"); if (saved === "monthly" || saved === "yearly") setPlan(saved); } catch { /* Storage is optional. */ }
    setCancelled(new URL(window.location.href).searchParams.get("checkout") === "cancelled");
  }, []);

  const choose = (nextPlan: PremiumPlan) => {
    setPlan(nextPlan);
    try { sessionStorage.setItem("premium-plan", nextPlan); } catch { /* Storage is optional. */ }
    setMessage("");
  };

  const startCheckout = async (plan: PremiumPlan) => {
    if (session.isPending || billing.loading || billing.error || subscribed) return;
    if (!session.data?.user) {
      window.location.assign(`/sign-in?${new URLSearchParams({ returnTo: "/pricing" }).toString()}`);
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/billing/checkout", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json", "Idempotency-Key": newImageOperationId() },
        body: JSON.stringify({ plan }),
      });
      const body = await response.json();
      if (!response.ok || typeof body?.data?.checkoutUrl !== "string") throw new Error(checkoutErrorMessage(body));
      const target = new URL(body.data.checkoutUrl);
      if (target.protocol !== "https:" || !["test.checkout.dodopayments.com", "checkout.dodopayments.com"].includes(target.hostname)) throw new Error("We can’t open checkout right now. Try again shortly.");
      window.location.assign(target.href);
    } catch (error) {
      setMessage(error instanceof Error && !(error instanceof TypeError) ? error.message : checkoutErrorMessage());
      setBusy(false);
    }
  };

  return (
    <>
      <section className="grid min-h-screen bg-white lg:grid-cols-2">
        <div className="flex items-center px-6 py-12 sm:px-12 lg:py-16">
          <div className="mx-auto w-full max-w-md">
            <a href="/" className="inline-flex min-h-11 items-center"><img src="/brand/safeimagetools-wordmark.svg" alt="SafeImageTools home" className="h-auto w-40" /></a>
            <h1 className="mt-10 text-4xl font-semibold tracking-tight text-[#172554]">{subscribed ? billing.data?.premiumActive ? "You have Premium" : "Manage your plan" : personalizedPending ? "Premium" : "Upgrade to Premium"}</h1>
            <p className="mt-3 text-base leading-7 text-[#5b6472]">{subscribed ? "Your plan and image allowance, all in one place." : <>Your finished image, in <strong className="font-semibold text-[#172554]">full size</strong>. Choose the plan that works for you.</>}</p>
            {cancelled && <p className="mt-5 rounded-xl bg-[#fff4dd] p-4 text-sm text-[#68552c]" role="status">You left checkout. Choose a plan when you’re ready.</p>}
            {message && <p className="mt-5 rounded-xl bg-[#fff5f2] p-4 text-sm text-[#8b3528]" role="alert">{message}</p>}
            {subscribed ? <><BillingSummary /><a href="/background-remover" className="mt-7 inline-flex min-h-14 w-full items-center justify-center rounded-xl bg-[#2563eb] px-4 text-base font-semibold text-white hover:bg-[#1d4ed8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Remove another background</a></> : personalizedPending ? <div className="mt-8 space-y-4" role="status" aria-label="Checking your plan"><div className="h-14 rounded-full bg-[#eff6ff]" /><div className="h-16 rounded-xl bg-[#eff6ff]" /><p className="text-sm text-[#5b6472]">Checking your plan…</p></div> : <>
            <div className="relative mt-8 grid grid-cols-2 rounded-full bg-[#eff6ff] p-1" role="group" aria-label="Billing frequency">
              <span aria-hidden="true" data-plan-indicator className={`pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-white shadow-sm transition-transform duration-200 ease-out motion-reduce:transition-none ${plan === "yearly" ? "translate-x-full" : "translate-x-0"}`} />
              <button type="button" aria-pressed={plan === "monthly"} onClick={() => choose("monthly")} disabled={busy} className="relative min-h-14 rounded-full px-2 text-sm font-semibold text-[#172554] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] disabled:opacity-55">Monthly</button>
              <button type="button" aria-pressed={plan === "yearly"} onClick={() => choose("yearly")} disabled={busy} className="relative min-h-14 rounded-full px-2 text-sm font-semibold text-[#172554] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] disabled:opacity-55"><span className="block">Yearly</span><span className="block text-xs text-[#3154c8]">Save {PREMIUM_PLANS.yearly.savingsPercent}%</span></button>
            </div>
            <div className="mt-7" aria-live="polite" aria-atomic="true">
              <p className="text-5xl font-semibold tracking-tight text-[#172554]">{plan === "yearly" ? formatPremiumMonthlyEquivalent() : formatPremiumPrice(plan)}<span className="ml-2 text-lg font-medium text-[#5b6472]">per month</span></p>
              <p className="mt-3 text-sm text-[#5b6472]">{plan === "yearly" ? `Billed annually at ${formatPremiumPrice("yearly")}` : `Billed monthly at ${formatPremiumPrice("monthly")}`}</p>
            </div>
            <button type="button" onClick={() => void startCheckout(plan)} disabled={busy || personalizedPending || billing.error || Boolean(session.data?.user && billing.data?.checkoutEnabled !== true)} className="mt-7 min-h-14 w-full rounded-xl bg-[#2563eb] px-4 text-base font-semibold text-white hover:bg-[#1d4ed8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-55">{busy ? "Opening secure checkout…" : personalizedPending ? "Checking your plan…" : `Continue with ${plan} plan`}</button>
            {!session.isPending && !session.error && !session.data?.user && <p className="mt-6 text-sm leading-6 text-[#5b6472]">You’ll <a href="/sign-in?returnTo=%2Fpricing" className="font-semibold text-[#3154c8] underline underline-offset-4">sign in</a> before payment. Already have Premium? Use the same Google account.</p>}
            {session.data?.user && <p className="mt-6 break-words text-sm text-[#5b6472]">Signed in as <strong className="font-semibold">{session.data.user.email}</strong>. <a href="/account" className="underline underline-offset-4">Your account</a></p>}
            <p className="mt-6 text-sm leading-6 text-[#5b6472]">Both plans renew automatically. Cancel from your account. Tax is calculated at checkout.</p>
            {session.data?.user && !personalizedPending && !billing.error && billing.data?.checkoutEnabled === false && <p className="mt-4 text-sm leading-6 text-[#5b6472]" role="status">Premium isn’t available yet. <a className="font-semibold underline underline-offset-4" href="/background-remover">Try a free preview</a>.</p>}
            {billing.error && <div className="mt-4"><p className="text-sm text-[#5b6472]" role="status">We can’t check your plan right now.</p><button type="button" onClick={() => void billing.refresh()} disabled={billing.refreshing} className="mt-2 min-h-11 rounded-xl border border-[#cfd4cc] px-4 text-sm font-semibold">{billing.refreshing ? "Checking…" : "Try again"}</button></div>}
            </>}
            {!subscribed && <a href="/" className="mt-7 inline-flex min-h-11 items-center text-sm font-semibold text-[#3154c8] underline underline-offset-4">Back to tools</a>}
          </div>
        </div>
        <PremiumBenefits subscribed={subscribed} />
      </section>
    </>
  );
}
