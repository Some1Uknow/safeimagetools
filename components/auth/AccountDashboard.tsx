import type { ReactNode } from "react";
import { AccountIcon, type AccountIconName } from "../icons/AccountIcon";

export type AccountSection = "profile" | "premium" | "security";
const sections: { id: AccountSection; label: string; icon: AccountIconName }[] = [
  { id: "profile", label: "Profile", icon: "user" },
  { id: "premium", label: "Premium", icon: "premium" },
  { id: "security", label: "Sign-in", icon: "security" },
];

export function AccountDashboard({ name, section, onSectionChange, onSignOut, busy, children }: {
  name: string;
  section: AccountSection;
  onSectionChange: (section: AccountSection) => void;
  onSignOut: () => void;
  busy: boolean;
  children: ReactNode;
}) {
  return <div className="mx-auto grid min-h-[calc(100dvh-72px)] max-w-7xl lg:grid-cols-[232px_minmax(0,1fr)]" data-account-dashboard>
    <aside className="min-w-0 border-b border-[#e4dfe9] bg-white px-4 py-4 sm:px-6 lg:flex lg:flex-col lg:border-r lg:border-b-0 lg:py-8">
      <div className="hidden items-center gap-3 border-b border-[#eeeaf2] pb-6 lg:flex" data-clarity-mask="true">
        <span aria-hidden="true" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#f2e7e0] text-lg font-semibold text-[#9c4537]">{name.slice(0, 1).toUpperCase()}</span>
        <p className="min-w-0 break-words text-sm font-semibold text-[#292039]">{name}</p>
      </div>
      <nav aria-label="Account settings" className="flex gap-1 lg:mt-6 lg:flex-col lg:gap-2">
        {sections.map(item => <a key={item.id} href={`#${item.id}`} onClick={event => { event.preventDefault(); onSectionChange(item.id); window.history.replaceState(window.history.state, "", `#${item.id}`); }} aria-current={section === item.id ? "location" : undefined}
          className={`flex min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-[13px] font-medium sm:gap-2 sm:px-3 sm:text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6451a1] lg:flex-none lg:justify-start lg:gap-3 ${section === item.id ? "bg-[#f1ebf7] text-[#604295]" : "text-[#676170] hover:bg-[#f7f3fa] hover:text-[#292039]"}`}>
          <AccountIcon kind={item.icon} />{item.label}
        </a>)}
      </nav>
      <div className="mt-auto hidden space-y-1 border-t border-[#eeeaf2] pt-5 lg:block">
        <a href="/" className="flex min-h-11 items-center gap-3 px-3 text-sm text-[#676170] hover:text-[#292039] focus-visible:outline-2 focus-visible:outline-[#6451a1]"><AccountIcon kind="back" />Back to tools</a>
        <a href="/contact" className="flex min-h-11 items-center gap-3 px-3 text-sm text-[#676170] hover:text-[#292039] focus-visible:outline-2 focus-visible:outline-[#6451a1]"><AccountIcon kind="help" />Help</a>
        <button type="button" onClick={onSignOut} disabled={busy} className="flex min-h-11 w-full items-center gap-3 px-3 text-sm text-[#9c3428] hover:bg-[#fff4f0] focus-visible:outline-2 focus-visible:outline-[#6451a1] disabled:opacity-60"><AccountIcon kind="logout" />{busy ? "Please wait…" : "Sign out"}</button>
      </div>
    </aside>
    <div className="min-w-0 bg-[#f8f6fa] px-4 py-7 sm:px-8 sm:py-10 lg:px-12">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-3xl font-semibold tracking-tight text-[#292039]">Your account</h1>
        <p className="mt-2 text-sm leading-6 text-[#676170]">Manage your profile, plan, and sign-in options.</p>
        <div className="mt-7 rounded-2xl border border-[#e4dfe9] bg-white p-5 sm:p-8" data-account-panel>{children}</div>
        <div className="mt-5 flex flex-wrap gap-x-5 gap-y-1 text-sm lg:hidden">
          <a href="/" className="inline-flex min-h-11 items-center gap-2 text-[#676170] underline underline-offset-4"><AccountIcon kind="back" />Back to tools</a>
          <a href="/contact" className="inline-flex min-h-11 items-center gap-2 text-[#676170] underline underline-offset-4"><AccountIcon kind="help" />Help</a>
          <button type="button" onClick={onSignOut} disabled={busy} className="inline-flex min-h-11 items-center gap-2 text-[#9c3428] underline underline-offset-4 disabled:opacity-60"><AccountIcon kind="logout" />Sign out</button>
        </div>
      </div>
    </div>
  </div>;
}
