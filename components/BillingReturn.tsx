import { useEffect, useState } from "react";
import { clearBillingState } from "@/lib/billing-state";
import { authClient } from "@/lib/auth-client";
import { imageToolPath, readImageContext } from "@/lib/image-session";

type ReturnState = "checking" | "confirmed" | "expired" | "reconciliation" | "timeout" | "sign-in" | "invalid";
const attemptPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export default function BillingReturn() {
  const session = authClient.useSession();
  const [attemptId, setAttemptId] = useState("");
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState<ReturnState>("checking");
  const [message, setMessage] = useState("Checking your payment…");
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
    if (!session.data?.user) {
      setState("sign-in");
      setMessage("Sign in to check the payment status for your account.");
      return;
    }
    let active = true;
    let timer: number | undefined;
    const started = Date.now();
    const poll = async () => {
      if (!active) return;
      if (Date.now() - started >= 5 * 60_000) {
        setState("timeout");
        setMessage("Your payment is taking longer to confirm. Check again or contact us if you’ve paid. Don’t pay again while we check.");
        return;
      }
      let delay = 5_000;
      try {
        const response = await fetch(`/api/billing/checkout-status?attemptId=${encodeURIComponent(attemptId)}`, { credentials: "same-origin", cache: "no-store" });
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
          setState("confirmed");
          setMessage("Premium is ready.");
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
          timer = window.setTimeout(() => void poll(), 30_000);
          return;
        }
        delay = Math.max(5, Math.min(60, Number(body?.data?.retryAfterSeconds) || 5)) * 1_000;
        setState("checking");
        setMessage("Checking your payment…");
      } catch {
        if (!active) return;
        setState("checking");
        setMessage("We can’t check your payment right now. We’ll try again shortly. Don’t pay again.");
      }
      timer = window.setTimeout(() => void poll(), delay);
    };
    void poll();
    return () => { active = false; if (timer !== undefined) window.clearTimeout(timer); };
  }, [attemptId, retry, session.data?.user, session.isPending]);

  const signInHref = `/sign-in?${new URLSearchParams({ returnTo: `/billing/success?attemptId=${attemptId}` }).toString()}`;

  return (
    <section className="mx-auto max-w-2xl px-4 py-16 sm:py-24">
      <p className="text-sm font-semibold uppercase tracking-[0.16em] text-[#587652]">Premium checkout</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight text-[#1e211e]">{state === "confirmed" ? "You’re all set." : state === "checking" || state === "reconciliation" ? "Checking your payment" : state === "expired" ? "Payment not completed" : state === "timeout" ? "Payment still pending" : state === "sign-in" ? "Sign in to continue" : "Check your account"}</h1>
      <div className="mt-6 rounded-2xl border border-[#e0e3dc] bg-white p-5 sm:p-7">
        <p className="text-sm leading-6 text-[#596057]" role={state === "invalid" ? "alert" : "status"} aria-live="polite">{message}</p>
        {state === "checking" && <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-[#e8eae5]"><div className="h-full w-1/3 animate-pulse rounded-full bg-[#64835d]" /></div>}
        {state === "sign-in" && <a href={signInHref} className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#1e211e] px-5 text-sm font-semibold text-white hover:bg-[#343934] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Sign in to continue</a>}
        {(state === "timeout" || state === "reconciliation") && <div className="mt-6 flex flex-wrap items-center gap-4"><button type="button" onClick={() => { setState("checking"); setMessage("Checking your payment…"); setRetry(value => value + 1); }} className="min-h-11 rounded-xl bg-[#1e211e] px-5 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Check again</button><a href="/contact" className="inline-flex min-h-11 items-center text-sm font-semibold underline">Contact us</a></div>}
        {state === "expired" && <a href="/pricing" className="mt-6 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#c84834] px-5 text-sm font-semibold text-white hover:bg-[#ae3928] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">Try checkout again</a>}
        <div className="mt-7 border-t border-[#e6e8e2] pt-5">
          <a href={returnPath} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-[#cfd4cc] px-5 text-sm font-semibold text-[#293128] hover:bg-[#f6f7f3] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{returnPath === "/account" ? "Go to your account" : "Return to your image"}</a>
          {returnPath !== "/account" && <p className="mt-2 text-xs leading-5 text-[#73776f]">Return to your image in this browser. If it expired during checkout, upload it again.</p>}
        </div>
      </div>
    </section>
  );
}
