import type { ReactNode } from "react";

export const fieldClass = "min-h-11 w-full min-w-0 rounded-md border border-[var(--sit-line)] bg-white px-2 text-base text-[var(--sit-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] disabled:bg-[#f3f4f0]";

export function PanelShell({ children, action, onAction, busy, disabled, error }: {
  children: ReactNode;
  action: string;
  onAction: () => void;
  busy?: boolean;
  disabled?: boolean;
  error?: string | null;
}) {
  return (
    <div className="flex min-h-0 flex-1 w-full flex-col border-t border-[var(--sit-line)] bg-white md:h-full md:border-l md:border-t-0">
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 pb-0 md:p-4">{children}</div>
      <div className="shrink-0 bg-white p-3 md:p-4">
        {error && <p role="alert" className="mb-2 text-xs text-red-700">{error}</p>}
        <button type="button" onClick={onAction} disabled={busy || disabled} className="flex min-h-11 w-full items-center justify-center rounded-md bg-[var(--sit-accent)] px-3 py-2 text-sm font-semibold text-white hover:bg-[var(--sit-accent-hover)] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">
          {action}
        </button>
      </div>
    </div>
  );
}
