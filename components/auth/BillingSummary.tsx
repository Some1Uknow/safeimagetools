import { useEffect, useState } from "react";
import { useBillingState } from "../../lib/billing-state";
import { AccountIcon } from "../icons/AccountIcon";

function formatDate(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeZone: "UTC" }).format(date) : "—";
}

export default function BillingSummary({ dashboard = false }: { dashboard?: boolean }) {
  const billing = useBillingState();
  const status = billing.data;
  const loading = billing.loading;
  const [busy, setBusy] = useState(false);
  const [portalError, setError] = useState("");
  const [checkoutMessage, setCheckoutMessage] = useState("");
  const error = portalError || (billing.error ? "We can’t load your plan right now. Click Try again to reload it." : "");
  const refresh = billing.refresh;

  useEffect(() => {
    const attemptId = new URL(window.location.href).searchParams.get("checkoutAttempt");
    if (!attemptId || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(attemptId)) return;
    let active = true;
    const startedAt = Date.now();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const poll = async () => {
      if (!active) return;
      if (Date.now() - startedAt >= 5 * 60_000) {
        setCheckoutMessage("Your payment is taking longer to confirm. Check your account later or contact us if you’ve paid. Don’t pay again.");
        return;
      }
      try {
        const response = await fetch(`/api/billing/checkout-status?attemptId=${encodeURIComponent(attemptId)}`, {
          credentials: "same-origin",
          cache: "no-store",
        });
        const result = await response.json();
        if (!response.ok) throw new Error("Checkout status is temporarily unavailable.");
        if (!active) return;
        if (result?.data?.state === "confirmed") {
          setCheckoutMessage("Premium is ready.");
          void refresh();
          return;
        }
        if (result?.data?.state === "expired") {
          setCheckoutMessage("Payment didn’t go through. You can try checkout again.");
          return;
        }
        if (result?.data?.state === "reconciliation_required") {
          setCheckoutMessage("We’re still checking your payment. Don’t pay again.");
          timer = setTimeout(() => void poll(), 30_000);
          return;
        }
        setCheckoutMessage("Checking your payment…");
        timer = setTimeout(() => void poll(), Math.max(5, Math.min(60, Number(result?.data?.retryAfterSeconds) || 5)) * 1_000);
      } catch {
        if (!active) return;
        setCheckoutMessage("We can’t check your payment right now. We’ll try again shortly. Don’t pay again.");
        timer = setTimeout(() => void poll(), 30_000);
      }
    };
    void poll();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, []);

  const openPortal = async () => {
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/billing/portal", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      });
      const result = await response.json();
      if (!response.ok || typeof result?.data?.portalUrl !== "string") throw new Error("The billing portal is temporarily unavailable.");
      window.location.assign(result.data.portalUrl);
    } catch {
      setError("We can’t open billing settings right now. Try again.");
      setBusy(false);
    }
  };

  const active = status?.premiumActive === true;
  return (
    <section className={dashboard ? undefined : "mt-7 border-t border-[#e6e8e2] pt-6"} aria-labelledby="billing-summary-heading">
      <h2 id="billing-summary-heading" className="flex items-center gap-3 text-xl font-semibold text-[#172554]"><AccountIcon kind="premium" />Premium</h2>
      {loading ? <p className="mt-3 text-sm text-[#626960]" role="status">Loading billing details…</p> : status ? <>
        <section className="account-credits-card" data-account-credit-card aria-labelledby="account-credits-heading">
          <div className="account-credits-card-heading">
            <div>
              <h3 id="account-credits-heading">Credits available</h3>
              <p>Ready for successful HD results and eligible batches.</p>
            </div>
            <AccountIcon kind="premium" className="account-credits-card-icon" />
          </div>
          <div className="account-credits-total" aria-label={`${status.aiCreditsRemaining.toLocaleString("en-US")} Credits`}>
            <strong>{status.aiCreditsRemaining.toLocaleString("en-US")}</strong>
            <span>Credits</span>
          </div>
          <div className="account-credits-breakdown">
            <div><span>Monthly allowance</span><strong>{status.usage.remaining}</strong></div>
            <div><span>One-Time balance</span><strong>{status.purchasedCredits}</strong></div>
          </div>
        </section>
        <div className={dashboard ? "mt-5 border-b border-[#e7edf5] pb-5" : "mt-3 rounded-2xl bg-[#f6f7f3] p-4"}>
          <p className="font-medium text-[#1e211e]">{active ? `Premium ${status.plan === "yearly" ? "yearly" : "monthly"}` : status.checkoutBlocked ? "Your plan needs attention" : "No active Premium plan"}</p>
          <p className="mt-1 text-sm text-[#626960]">
            {active
              ? status.cancelAtPeriodEnd
                ? `Access continues through ${formatDate(status.paidThrough)}.`
                : `Next renewal: ${formatDate(status.renewalAt)}.`
              : status.checkoutBlocked ? "Open billing settings to check your payment or subscription." : "Choose a plan when you are ready to use Premium features."}
          </p>
          <p className="mt-2 text-sm text-[#626960]">{status?.purchasedCredits ?? 0} purchased credits · never expire</p>
          {active && <p className="mt-2 text-sm text-[#626960]">{status.usage.remaining} of {status.usage.total} monthly credits remaining</p>}
          {active && status.usage.resetsAt && <p className="mt-1 text-xs text-[#626960]">Allowance resets {formatDate(status.usage.resetsAt)} (UTC).</p>}
          {active && !status.accessFresh && <p className="mt-2 text-xs text-amber-800">We’re checking your plan. New image edits may take a moment to become available.</p>}
        </div>
        {status.plan && <button type="button" onClick={openPortal} disabled={busy} className="mt-3 min-h-11 rounded-xl border border-[#cfd4cc] px-4 font-medium text-[#293128] hover:bg-[#f6f7f3] disabled:opacity-60">{busy ? "Opening…" : "Manage subscription"}</button>}
        {!status.plan && <a href="/pricing" className="mt-3 inline-flex min-h-11 items-center justify-center rounded-xl bg-[#3f633d] px-4 text-sm font-semibold text-white hover:bg-[#345331] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#557c52]">View Premium plans</a>}
      </> : <p className="mt-3 text-sm text-[#626960]" role="alert">{error}</p>}
      {checkoutMessage && <div className="mt-3"><p className="text-sm text-[#486b46]" role="status">{checkoutMessage}</p><a href="/contact" className="inline-flex min-h-11 items-center text-sm font-semibold underline">Need help?</a></div>}
      {!loading && error && status && <p className="mt-3 text-sm text-red-700" role="alert">{error}</p>}
      {billing.error && !loading && <button type="button" onClick={() => { setError(""); void refresh(); }} className="mt-3 min-h-11 rounded-xl border border-[#cfd4cc] px-4 font-medium text-[#293128]">Try again</button>}
    </section>
  );
}
