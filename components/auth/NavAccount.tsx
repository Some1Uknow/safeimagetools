import { useEffect, useRef, useState, type ReactNode } from "react";
import { authClient } from "../../lib/auth-client";
import { clearBillingState, useBillingState } from "../../lib/billing-state";
import { identifyAnalyticsUser, resetAnalyticsIdentity } from "../../lib/analytics";

import { AccountIcon } from "../icons/AccountIcon";

interface NavAccountProps { locale?: string; }

export default function NavAccount({ locale }: NavAccountProps) {
  const billing = useBillingState();
  const enSuffix = locale && locale !== "en" ? " (EN)" : "";
  const session = billing.session;
  const detail = useRef<HTMLDetailsElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const analyticsUserIdRef = useRef<string | null>(null);
  useEffect(() => {
    const outside = (event: PointerEvent) => {if (event.target instanceof Node && !detail.current?.contains(event.target) && detail.current) detail.current.open = false;};
    const escape = (event: KeyboardEvent) => {if(event.key === "Escape" && detail.current?.open){detail.current.open=false;detail.current.querySelector("summary")?.focus();}};
    document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape);
    return () => {document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);};
  }, []);
  const signedIn = Boolean(session.data?.user);
  const userId = session.data?.user.id ?? null;
  useEffect(() => {
    if (session.isPending || session.error) return;
    if (userId) {
      analyticsUserIdRef.current = userId;
      void identifyAnalyticsUser(userId);
    } else if (analyticsUserIdRef.current) {
      analyticsUserIdRef.current = null;
      void resetAnalyticsIdentity();
    }
  }, [session.error, session.isPending, userId]);
  const credits = billing.data?.aiCreditsRemaining;
  const hasBalance = signedIn && !session.isPending && !session.error && !billing.loading && !billing.error && typeof credits === "number" && Number.isFinite(credits) && credits >= 0;
  const exactBalance = hasBalance ? credits.toLocaleString("en-US") : null;
  const creditDetail = hasBalance && billing.data
    ? `${billing.data.usage.remaining} monthly credits · ${billing.data.purchasedCredits} purchased credits.`
    : undefined;
  const withCredits = (account: ReactNode) => <div className="flex items-center gap-1 sm:gap-3">
    {hasBalance && <a href="/account#premium" aria-label={`${exactBalance} Credits`} title={creditDetail}
      data-clarity-mask="true" data-nav-credits
      className="sit-nav-credit-badge">
      <span className="sit-nav-credit-count">{exactBalance}</span>
      <span className="sit-nav-credit-coin" aria-hidden="true">🪙</span>
      <span className="sit-nav-credit-label">Credits{enSuffix}</span>
    </a>}
    {account}
  </div>;
  if (session.error) return withCredits(<details ref={detail} className="relative">
    <summary aria-label="Your account" className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-full border border-[var(--sit-line)] bg-[var(--sit-blue-surface)] text-[var(--sit-link)] [&::-webkit-details-marker]:hidden"><AccountIcon kind="user" /></summary>
    <div className="absolute right-0 top-[calc(100%+0.75rem)] z-50 w-64 rounded-2xl border border-[var(--sit-line)] bg-white p-5 shadow-lg">
      <p role="status" className="text-sm">We couldn’t check your account. Please retry.</p>
      <a href="/account#profile" className="mt-3 flex min-h-11 items-center text-sm font-semibold">Account settings{enSuffix}</a>
      <button type="button" onClick={() => void session.refetch()} className="min-h-11 text-sm font-semibold text-[var(--sit-link)]">Retry account check</button>
    </div>
  </details>);
  if (session.isPending) return withCredits(<span className="flex h-11 w-11 items-center justify-center rounded-full border border-[var(--sit-line)] bg-[var(--sit-blue-surface)] text-[var(--sit-link)]" role="status" aria-label="Checking account"><AccountIcon kind="user" /></span>);
  const user = session.data?.user;
  if (!user) return withCredits(<div className="flex items-center gap-1 sm:gap-3"><a href="/sign-in" className="inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap px-2 text-sm font-semibold text-[var(--sit-ink)] hover:text-[var(--sit-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4264d8]" aria-label="Login"><AccountIcon kind="login" /><span className="hidden sm:inline">Login{enSuffix}</span></a><a href="/sign-up" className="hidden min-h-11 items-center gap-2 whitespace-nowrap rounded-xl bg-[var(--sit-accent)] px-3 text-sm font-semibold text-white hover:bg-[var(--sit-accent-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4264d8] sm:inline-flex sm:px-4"><span className="hidden sm:inline-flex"><AccountIcon kind="user" /></span>Sign up{enSuffix}</a></div>);
  const logout = async () => {
    setBusy(true);setError("");
    try {const result=await authClient.signOut();if(result.error)throw new Error("Couldn’t log out. Try again.");clearBillingState();await session.refetch();if(detail.current)detail.current.open=false;}
    catch {setError("Couldn’t log out. Try again.");}
    finally {setBusy(false);}
  };
  return withCredits(<details ref={detail} className="relative">
    <summary aria-label="Your account" className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-full border border-[var(--sit-line)] bg-[var(--sit-blue-surface)] text-[var(--sit-link)] hover:border-[#3154c8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4264d8] [&::-webkit-details-marker]:hidden"><AccountIcon kind="user" /></summary>
    <div className="absolute right-0 top-[calc(100%+0.75rem)] z-50 w-[min(19rem,calc(100vw-2rem))] rounded-2xl border border-[var(--sit-line)] bg-white p-5 shadow-[0_16px_48px_rgba(41,32,57,0.14)]">
      <div className="flex items-center gap-3 border-b border-[var(--sit-line)] pb-4"><span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#dbeafe] text-lg font-semibold text-[#1d4ed8]">{(user.name || user.email).slice(0,1).toUpperCase()}</span><div className="min-w-0" data-clarity-mask="true"><p className="truncate text-sm font-semibold text-[#172554]">{user.name || "Your account"}</p><p className="mt-1 truncate text-xs text-[#5b6472]">{user.email}</p></div></div>
      <div className="mt-3 space-y-1"><a href="/account#profile" className="flex min-h-11 items-center gap-3 rounded-lg px-2 text-sm font-medium text-[var(--sit-ink)] hover:bg-[var(--sit-blue-surface)] focus-visible:outline-2 focus-visible:outline-[#4264d8]"><AccountIcon kind="settings" />Account settings{enSuffix}</a><a href={billing.data?.premiumActive || billing.data?.checkoutBlocked ? "/account#premium" : "/pricing"} className="flex min-h-11 items-center gap-3 rounded-lg px-2 text-sm font-medium text-[var(--sit-link)] hover:bg-[var(--sit-blue-surface)] focus-visible:outline-2 focus-visible:outline-[#4264d8]"><AccountIcon kind="premium" />{billing.data?.premiumActive || billing.data?.checkoutBlocked ? "Manage Premium" : "Premium plans"}{enSuffix}</a></div>
      <button type="button" onClick={() => void logout()} disabled={busy} className="mt-3 flex min-h-11 w-full items-center gap-3 border-t border-[var(--sit-line)] px-2 pt-3 text-sm font-medium text-[var(--sit-ink)] hover:text-[var(--sit-accent)] focus-visible:outline-2 focus-visible:outline-[#4264d8] disabled:opacity-60"><AccountIcon kind="logout" />{busy ? "Logging out…" : "Log out"}</button>
      {error && <p role="alert" className="mt-3 text-sm text-[#9c3428]">{error}</p>}
    </div>
  </details>);
}
