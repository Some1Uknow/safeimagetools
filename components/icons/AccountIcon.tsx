export type AccountIconName = "user" | "settings" | "premium" | "logout" | "login" | "security" | "mail" | "check" | "help" | "back";

const paths: Record<AccountIconName, string> = {
  user: "M20 21v-2a7 7 0 0 0-14 0v2M17 7a5 5 0 1 1-10 0 5 5 0 0 1 10 0",
  settings: "m10 3-.7 2.2-2 .9-2.1-.5-2 3.4 1.5 1.7v2.6L3.2 15l2 3.4 2.1-.5 2 .9.7 2.2h4l.7-2.2 2-.9 2.1.5 2-3.4-1.5-1.7v-2.6L20.8 9l-2-3.4-2.1.5-2-.9L14 3h-4ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
  premium: "m3 6 4 3 5-6 5 6 4-3-2 13H5L3 6Zm3 10h12",
  logout: "M9 4H4v16h5m4-13 5 5-5 5m-6-5h11",
  login: "M15 4h5v16h-5M9 7l5 5-5 5M4 12h10",
  security: "M6 10V7a6 6 0 0 1 12 0v3M5 10h14v11H5V10Zm7 4v3",
  mail: "M3 5h18v14H3V5Zm0 1 9 7 9-7",
  check: "m5 12 4 4L19 6",
  help: "M9 9a3 3 0 1 1 5 2.2c-1.3.8-2 1.3-2 2.8m0 3h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
  back: "m10 5-7 7 7 7M3 12h18",
};

export function AccountIcon({ kind, className = "h-5 w-5 shrink-0" }: { kind: AccountIconName; className?: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className}><path d={paths[kind]} /></svg>;
}
