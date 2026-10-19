import { useEffect, useRef, useState } from "react";
import PremiumBenefits from "./PremiumBenefits";
import { formatPremiumPrice, formatPremiumMonthlyEquivalent, PREMIUM_PLANS, type PremiumPlan } from "@/lib/premium-pricing";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCheckout: (plan: PremiumPlan) => void;
  busy?: boolean;
  message?: string;
  checkoutEnabled?: boolean;
  initialPlan?: PremiumPlan;
}

export default function PremiumDialog({ open, onOpenChange, onCheckout, busy = false, message = "", checkoutEnabled = true, initialPlan = "yearly" }: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const [plan, setPlan] = useState<PremiumPlan>(initialPlan);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setPlan(initialPlan);
      openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [initialPlan, open]);

  const close = () => onOpenChange(false);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="premium-dialog-title"
      aria-describedby="premium-dialog-description"
      onCancel={(event) => { event.preventDefault(); close(); }}
      onClose={() => {
        if (open) onOpenChange(false);
        openerRef.current?.focus();
      }}
      onClick={(event) => { if (event.target === event.currentTarget) close(); }}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const items = [...(dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input:not([disabled])') ?? [])];
        if (!items.length) return;
        const first = items[0];
        const last = items.at(-1)!;
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
      }}
      className="m-auto w-[min(94vw,64rem)] max-w-[64rem] rounded-2xl border border-[#e3e5df] bg-white p-0 text-[#1e211e] shadow-[0_28px_80px_rgba(22,31,20,0.22)] backdrop:bg-[#182116]/55"
    >
      <div className="grid lg:grid-cols-2"><div className="p-5 sm:p-9">
        <div className="flex items-start justify-between gap-5">
          <div>
            <h2 id="premium-dialog-title" className="text-2xl font-semibold tracking-tight">Get the full-size result</h2>
          </div>
          <button type="button" onClick={close} aria-label="Close plans" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#d8dbd4] text-xl text-[#555d52] hover:bg-[#f5f6f2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-5 w-5"><path d="m6 6 12 12M18 6 6 18" strokeLinecap="round" /></svg></button>
        </div>
        <p id="premium-dialog-description" className="mt-3 text-sm leading-6 text-[#626760]">Download your result at <strong className="font-semibold text-[#343934]">original size</strong>. Premium includes <strong className="font-semibold text-[#343934]">200 images per month</strong> across both background tools.</p>

        <div className="relative mt-6 grid grid-cols-2 rounded-full bg-[#f2f3ef] p-1" role="group" aria-label="Billing frequency">
          <span aria-hidden="true" data-plan-indicator className={`pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-0.25rem)] rounded-full bg-white shadow-sm transition-transform duration-200 ease-out motion-reduce:transition-none ${plan === "yearly" ? "translate-x-full" : "translate-x-0"}`} />
          <button type="button" aria-pressed={plan === "monthly"} onClick={() => setPlan("monthly")} className={`relative min-h-12 rounded-full px-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] ${plan === "monthly" ? "text-[#1e211e]" : "text-[#626760]"}`}>Monthly</button>
          <button type="button" aria-pressed={plan === "yearly"} onClick={() => setPlan("yearly")} className={`relative min-h-12 rounded-full px-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] ${plan === "yearly" ? "text-[#1e211e]" : "text-[#626760]"}`}><span className="block">Yearly</span><span className="block text-xs">Save {PREMIUM_PLANS.yearly.savingsPercent}%</span></button>
        </div>

        <div className="mt-4 rounded-2xl border border-[#e1e5db] bg-[#f8faf6] p-4">
          <p className="text-4xl font-semibold tracking-tight">{plan === "yearly" ? formatPremiumMonthlyEquivalent() : formatPremiumPrice(plan)}<span className="ml-2 text-base font-medium text-[#626760]">per month</span></p>
          <p className="mt-2 text-sm leading-5 text-[#626760]">
            {plan === "monthly"
              ? "Due today; renews monthly until cancelled."
              : `Billed annually at ${formatPremiumPrice("yearly")}. Renews yearly until cancelled.`}
          </p>
          <p className="mt-2 text-xs leading-5 text-[#626760]">Tax is calculated at checkout.</p>
        </div>
        {message && <p className="mt-4 rounded-xl bg-[#fff5f2] px-3 py-2 text-sm text-[#8b3528]" role="alert">{message}</p>}
        <button
          type="button"
          onClick={() => onCheckout(plan)}
          disabled={busy || !checkoutEnabled}
          className="mt-5 min-h-12 w-full rounded-xl bg-[#2563eb] px-4 text-sm font-semibold text-white transition hover:bg-[#1d4ed8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-55"
        >
          {busy ? "Opening secure checkout…" : checkoutEnabled ? `Continue with ${plan} plan` : "Checkout is not available yet"}
        </button>
        <p className="mt-3 text-center text-xs leading-5 text-[#73776f]">Cancel from your account at any time. Access continues through your paid term.</p>
      </div><div className="hidden lg:block [&>aside]:min-h-full [&>aside]:px-9 [&>aside]:py-10 [&_h2]:text-4xl"><PremiumBenefits /></div></div>
    </dialog>
  );
}
