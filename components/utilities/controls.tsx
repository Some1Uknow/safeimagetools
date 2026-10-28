import type React from "react";

export const controlClass = "mt-1 min-h-11 w-full rounded border border-[var(--sit-control-line)] bg-white px-3 py-2 text-sm text-[var(--sit-ink)] focus:border-[#4264d8] focus:outline-none focus:ring-1 focus:ring-[#4264d8]";

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return <label className="block text-xs font-medium text-[var(--sit-muted)]">{label}{children}{hint && <span className="mt-1 block text-[11px] font-normal leading-5">{hint}</span>}</label>;
}

export function RangeField({ label, value, min, max, step = 1, onChange, suffix = "%" }: { label: string; value: number; min: number; max: number; step?: number; onChange: (value: number) => void; suffix?: string }) {
  return <Field label={`${label} · ${value}${suffix}`}><input className="mt-2 w-full accent-[#4264d8]" type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.currentTarget.value))} /></Field>;
}
