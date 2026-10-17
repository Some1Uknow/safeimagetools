import { useEffect, useRef, useState } from "react";
import { authClient } from "../../lib/auth-client";
import { clearBillingState, useBillingState } from "../../lib/billing-state";

import { AccountIcon } from "../icons/AccountIcon";

export default function NavAccount() {
  const billing = useBillingState();
  const session = billing.session;
  const detail = useRef<HTMLDetailsElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const outside = (event: PointerEvent) => {if (event.target instanceof Node && !detail.current?.contains(event.target) && detail.current) detail.current.open = false;};
    const escape = (event: KeyboardEvent) => {if(event.key === "Escape" && detail.current?.open){detail.current.open=false;detail.current.querySelector("summary")?.focus();}};
    document.addEventListener("pointerdown",outside);document.addEventListener("keydown",escape);
    return () => {document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",escape);};
  }, []);
  if (session.error) return <button type="button" onClick={() => void session.refetch()} aria-label="Retry account check" className="flex h-11 w-11 items-center justify-center rounded-full border border-[#ded9e6] bg-[#f6f2fa] text-[#604295]"><AccountIcon kind="user" /></button>;
  if (session.isPending) return <span className="flex h-11 w-11 items-center justify-center rounded-full border border-[#ded9e6] bg-[#f6f2fa] text-[#604295]" role="status" aria-label="Checking account"><AccountIcon kind="user" /></span>;
  const user = session.data?.user;
  if (!user) return <div className="flex items-center gap-1 sm:gap-3"><a href="/sign-in" className="inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap px-2 text-sm font-semibold text-[#343934] hover:text-[#c84834] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6451a1]" aria-label="Login"><AccountIcon kind="login" /><span className="hidden sm:inline">Login</span></a><a href="/sign-up" className="inline-flex min-h-11 items-center gap-2 whitespace-nowrap rounded-xl bg-[#c84834] px-3 text-sm font-semibold text-white hover:bg-[#ae3928] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6451a1] sm:px-4"><span className="hidden sm:inline-flex"><AccountIcon kind="user" /></span>Sign up</a></div>;
  const logout = async () => {
    setBusy(true);setError("");
    try {const result=await authClient.signOut();if(result.error)throw new Error("Couldn’t log out. Try again.");clearBillingState();await session.refetch();if(detail.current)detail.current.open=false;}
    catch {setError("Couldn’t log out. Try again.");}
    finally {setBusy(false);}
  };
  return <details ref={detail} className="relative">
    <summary aria-label="Your account" className="flex h-11 w-11 cursor-pointer list-none items-center justify-center rounded-full border border-[#ded9e6] bg-[#f6f2fa] text-[#604295] hover:border-[#604295] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6451a1] [&::-webkit-details-marker]:hidden"><AccountIcon kind="user" /></summary>
    <div className="absolute right-0 top-[calc(100%+0.75rem)] z-50 w-[min(19rem,calc(100vw-2rem))] rounded-2xl border border-[#e4dfe9] bg-white p-5 shadow-[0_16px_48px_rgba(41,32,57,0.14)]">
      <div className="flex items-center gap-3 border-b border-[#eeeaf2] pb-4"><span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#f2e7e0] text-lg font-semibold text-[#9c4537]">{(user.name || user.email).slice(0,1).toUpperCase()}</span><div className="min-w-0" data-clarity-mask="true"><p className="truncate text-sm font-semibold text-[#292039]">{user.name || "Your account"}</p><p className="mt-1 truncate text-xs text-[#676170]">{user.email}</p></div></div>
      <div className="mt-3 space-y-1"><a href="/account#profile" className="flex min-h-11 items-center gap-3 rounded-lg px-2 text-sm font-medium text-[#343934] hover:bg-[#f6f2fa] focus-visible:outline-2 focus-visible:outline-[#6451a1]"><AccountIcon kind="settings" />Account settings</a><a href={billing.data?.premiumActive || billing.data?.checkoutBlocked ? "/account#premium" : "/pricing"} className="flex min-h-11 items-center gap-3 rounded-lg px-2 text-sm font-medium text-[#604295] hover:bg-[#f6f2fa] focus-visible:outline-2 focus-visible:outline-[#6451a1]"><AccountIcon kind="premium" />{billing.data?.premiumActive || billing.data?.checkoutBlocked ? "Manage Premium" : "Premium plans"}</a></div>
      <button type="button" onClick={() => void logout()} disabled={busy} className="mt-3 flex min-h-11 w-full items-center gap-3 border-t border-[#eeeaf2] px-2 pt-3 text-sm font-medium text-[#343934] hover:text-[#c84834] focus-visible:outline-2 focus-visible:outline-[#6451a1] disabled:opacity-60"><AccountIcon kind="logout" />{busy ? "Logging out…" : "Log out"}</button>
      {error && <p role="alert" className="mt-3 text-sm text-[#9c3428]">{error}</p>}
    </div>
  </details>;
}
