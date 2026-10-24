import { currentPremiumFlow, notifyPremiumFlow } from "@/lib/premium-flow";
import { trackSubscriptionConfirmed } from "@/lib/premium-analytics";
import { useEffect, useState } from "react";
import { clearBillingState } from "@/lib/billing-state";
import { authClient } from "@/lib/auth-client";
import { imageToolPath, readImageContext } from "@/lib/image-session";

type ReturnState = "checking" | "confirmed" | "expired" | "reconciliation" | "timeout" | "sign-in" | "invalid";
const attemptPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function BillingReturn() {
  const session = authClient.useSession();
  const userId = session.data?.user?.id;
  const [attemptId, setAttemptId] = useState("");
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState<ReturnState>("checking");
  const [message, setMessage] = useState("Confirming your payment…");
  const [returnPath, setReturnPath] = useState("/account");

  useEffect(() => {
    const attempt = new URL(window.location.href).searchParams.get("attemptId") ?? "";
    setAttemptId(attempt);
    if (!attemptPattern.test(attempt)) {
      setState("invalid");
      setMessage("This checkout link isn’t valid. Check your account to see whether Premium is active.");
    }
    const context = readImageContext();
    setReturnPath(context ? imageToolPath(context.action) : "/account");
  }, []);

  useEffect(() => {
    if (!attemptPattern.test(attemptId) || session.isPending) return;
    if (!userId) {
      setState("sign-in");
      setMessage("Sign in to check the payment status for your account.");
      return;
    }
    let active = true;
    let timer: number | undefined;
    const started = Date.now();
    const controller = new AbortController();
    // Poll local confirmation independently of the provider API cooldown.
    const confirmationDelay = () => document.hidden ? 15_000 : Date.now() - started < 30_000 ? 2_000 : 5_000;
    const poll = async () => {
      if (!active) return;
      if (Date.now() - started >= 5 * 60_000) {
        setState("timeout");
        setMessage("Your payment is taking longer to confirm. Check again or contact us if you’ve paid. Don’t pay again while we check.");
        return;
      }
      let delay = confirmationDelay();
      try {
        const response = await fetch(`/api/billing/checkout-status?attemptId=${encodeURIComponent(attemptId)}`, { credentials: "same-origin", cache: "no-store", signal: controller.signal });
        const body = await response.json();
        if (response.status === 401) {
          if (!active) return;
          setState("sign-in");
          setMessage("Sign in again to check your payment.");
          return;
        }
        if (response.status === 400 || response.status === 404) {
          if (!active) return;
          setState("invalid");
          setMessage("We can’t find this checkout in your account. Check that you’re signed in with the account you used to pay.");
          return;
        }
        if (!response.ok) throw new Error("Payment check unavailable");
        if (!active) return;
        if (body?.data?.state === "confirmed") {
          clearBillingState();
          const flow = currentPremiumFlow();
          await trackSubscriptionConfirmed(attemptId, flow?.plan, flow ?? undefined);
          if (flow) {
            notifyPremiumFlow(flow, "confirmed");
            sessionStorage.removeItem("premium-active-flow");
            window.close();
          }
          setState("confirmed");
          setMessage("Your purchase is ready. Return to your images.");
          return;
        }
        if (body?.data?.state === "expired") {
          setState("expired");
          setMessage("Payment didn’t go through. Try again and complete your bank’s verification, or use another payment method.");
          return;
        }
        if (body?.data?.state === "reconciliation_required") {
          setState("reconciliation");
          setMessage("We’re still checking your payment. Don’t pay again. You can leave this page and check your account later.");
          timer = window.setTimeout(() => void poll(), 5_000);
          return;
        }
        delay = confirmationDelay();
        setState("checking");
        setMessage("Confirming your payment…");
      } catch {
        if (!active) return;
        delay = 5_000;
        setState("checking");
        setMessage("We can’t check your payment right now. We’ll try again shortly. Don’t pay again.");
      }
      timer = window.setTimeout(() => void poll(), delay);
    };
    void poll();
    return () => { active = false; controller.abort(); if (timer !== undefined) window.clearTimeout(timer); };
  }, [attemptId, retry, userId, session.isPending]);

  const signInHref = `/sign-in?${new URLSearchParams({ returnTo: `/billing/success?attemptId=${attemptId}` }).toString()}`;

  return (
    <section className="mx-auto max-w-2xl px-4 py-16 sm:py-24">
      {(state === "checking" || state === "reconciliation") && <div aria-hidden="true" data-payment-spinner className="mb-7 h-16 w-16 animate-spin rounded-full border-[5px] border-[#e8eae5] border-t-[#4264d8] motion-reduce:animate-none" />}
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[#1e211e]">{state === "confirmed" ? "You’re all set." : state === "checking" || state === "reconciliation" ? "Confirming your payment" : state === "expired" ? "Payment not completed" : state === "timeout" ? "Payment still pending" : state === "sign-in" ? "Sign in to continue" : "Check your account"}</h1>
      <div className="mt-6 rounded-2xl border border-[#e0e3dc] bg-white p-5 sm:p-7">
        <p className="text-sm leading-6 text-[#596057]" role={state === "invalid" ? "alert" : "status"} aria-live="polite">{message}</p>
        {state === "sign-in" && <a href={signInHref} className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#1e211e] px-5 text-sm font-semibold text-white hover:bg-[#343934] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Sign in to continue</a>}
        {(state === "timeout" || state === "reconciliation") && <div className="mt-6 flex flex-wrap items-center gap-4"><button type="button" onClick={() => { setState("checking"); setMessage("Confirming your payment…"); setRetry(value => value + 1); }} className="min-h-11 rounded-xl bg-[#1e211e] px-5 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Check again</button><a href="/contact" className="inline-flex min-h-11 items-center text-sm font-semibold underline">Contact us</a></div>}
        {state === "expired" && <a href="/pricing" className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#2563eb] px-5 text-sm font-semibold text-white hover:bg-[#1d4ed8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Try checkout again</a>}
        <div className="mt-7 border-t border-[#e6e8e2] pt-5">
          <a href={returnPath} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#cfd4cc] px-5 text-sm font-semibold text-[#293128] hover:bg-[#f6f7f3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{returnPath === "/account" ? "Go to your account" : "Return to your image"}</a>
          {returnPath !== "/account" && <p className="mt-2 text-xs leading-5 text-[#73776f]">Return to your image in this browser. If it expired during checkout, upload it again.</p>}
        </div>
      </div>
    </section>
  );
}
