"use client";

/**
 * GTA Online crew emblem converter.
 *
 * Drop in an image, choose a resize and colour budget, build the scanline-gradient SVG,
 * then generate the Social Club editor console payload. Everything happens locally.
 */

import { useCallback, useMemo, useRef, useState } from "react";
import { editorText } from "@/lib/i18n/french-editor";
import {
  EMBLEM_PAYLOAD_LIMIT,
  autoEmblemSize,
  convertEmblem,
  emblemConsoleCode,
  type EmblemOptions,
  type EmblemPrecision,
  type EmblemSize,
  type EmblemResult,
} from "@/lib/gta-emblem";

interface Props {
  locale?: string;
}

const SIZES: EmblemSize[] = [64, 128, 256, 512];
const PRECISIONS: { value: EmblemPrecision; label: string }[] = [
  { value: 3, label: "Low" },
  { value: 4, label: "Medium" },
  { value: 5, label: "High" },
];

const DEFAULTS: EmblemOptions = {
  size: 128,
  smoothing: true,
  lowColour: false,
  orientation: "auto",
  precision: 3,
};

function ChoiceRow<T extends string | number | boolean>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`min-h-11 rounded-lg px-3 text-sm font-semibold ring-1 transition-colors ${
            value === option.value
              ? "bg-[var(--sit-ink)] text-white ring-[var(--sit-ink)]"
              : "bg-white text-[var(--sit-muted)] ring-[var(--sit-line)] hover:text-[var(--sit-ink)]"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function GtaEmblemMaker({ locale = "en" }: Props) {
  const tx = useCallback((text: string) => editorText(locale, text), [locale]);

  const [fileName, setFileName] = useState("");
  const [source, setSource] = useState("");
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [options, setOptions] = useState<EmblemOptions>(DEFAULTS);
  const [result, setResult] = useState<EmblemResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState("");
  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const percent = useMemo(
    () => (result ? Math.min(100, (result.encodedLength / EMBLEM_PAYLOAD_LIMIT) * 100) : 0),
    [result],
  );
  const tooLarge = Boolean(result && result.encodedLength >= EMBLEM_PAYLOAD_LIMIT);

  const readFile = useCallback(
    (file: File) => {
      setResult(null);
      setCode("");
      setError("");
      if (!file.type.startsWith("image/")) {
        setError(tx("Choose a PNG, JPG, WEBP or another browser-supported image."));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const data = String(reader.result ?? "");
        const next = new Image();
        next.onload = () => {
          setImage(next);
          setSource(data);
          setFileName(file.name);
          setOptions((current) => ({ ...current, size: autoEmblemSize(next) }));
        };
        next.onerror = () => setError(tx("The selected image could not be decoded."));
        next.src = data;
      };
      reader.onerror = () => setError(tx("Could not read that image."));
      reader.readAsDataURL(file);
    },
    [tx],
  );

  const build = useCallback(async () => {
    if (!source) {
      setError(tx("Import an image first."));
      return;
    }
    setBusy(true);
    setError("");
    setCode("");
    try {
      if (!image) throw new Error(tx("The selected image is still loading."));
      const next = convertEmblem(image, options);
      setResult(next);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : tx("Emblem conversion failed."));
    } finally {
      setBusy(false);
    }
  }, [source, image, options, tx]);

  const generateCode = useCallback(() => {
    if (!result || result.encodedLength >= EMBLEM_PAYLOAD_LIMIT) return;
    setCode(emblemConsoleCode(result));
    setCopied(false);
  }, [result]);

  const copyCode = useCallback(async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError(tx("Your browser blocked clipboard access. Select the code and copy it manually."));
    }
  }, [code, tx]);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)]">
      <h2 data-upload-heading className="sr-only">
        {tx("Choose an image to convert into a crew emblem")}
      </h2>
      <section className="flex flex-col gap-4 rounded-xl border border-[var(--sit-line)] bg-[var(--sit-surface)] p-4">
        <div className="flex items-center gap-3 rounded-xl border border-dashed border-[var(--sit-line)] p-3">
          <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-lg bg-[repeating-conic-gradient(#eef0f2_0_25%,#ffffff_0_50%)] bg-[length:12px_12px]">
            {source ? (
              <img src={source} alt={tx("Imported emblem source")} className="size-full object-contain" />
            ) : (
              <span className="text-2xl text-[var(--sit-muted)]">◇</span>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="min-h-11 rounded-lg bg-[var(--sit-accent)] px-4 text-sm font-semibold text-white hover:bg-[var(--sit-accent-hover)]"
            >
              {tx("Import image")}
            </button>
            <p className="mt-1 truncate text-xs text-[var(--sit-muted)]">
              {fileName || tx("No image selected")}
            </p>
            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              className="sr-only"
              data-upload="emblem-source"
              aria-label={tx("Import image")}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) readFile(file);
                event.target.value = "";
              }}
            />
          </div>
        </div>

        <p className="text-xs leading-relaxed text-[var(--sit-muted)]">
          {tx("Your source image is processed locally in this browser.")}
        </p>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--sit-ink)]">{tx("Source image resize")}</p>
          <ChoiceRow
            label={tx("Source image resize")}
            value={options.size}
            options={SIZES.map((size) => ({ value: size, label: String(size) }))}
            onChange={(size) => setOptions((current) => ({ ...current, size }))}
          />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--sit-ink)]">{tx("Resize smoothing")}</p>
          <ChoiceRow
            label={tx("Resize smoothing")}
            value={options.smoothing}
            options={[
              { value: true, label: tx("On") },
              { value: false, label: tx("Off") },
            ]}
            onChange={(smoothing) => setOptions((current) => ({ ...current, smoothing }))}
          />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--sit-ink)]">{tx("Colour mode")}</p>
          <ChoiceRow
            label={tx("Colour mode")}
            value={options.lowColour}
            options={[
              { value: true, label: tx("Low") },
              { value: false, label: tx("Full") },
            ]}
            onChange={(lowColour) => setOptions((current) => ({ ...current, lowColour }))}
          />
          <p className="text-xs leading-relaxed text-[var(--sit-muted)]">
            {tx("Low colour reduces payload size; Full keeps the source colours.")}
          </p>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--sit-ink)]">{tx("SVG creation method")}</p>
          <ChoiceRow
            label={tx("SVG creation method")}
            value={options.orientation}
            options={[
              { value: "auto", label: tx("Auto") },
              { value: "rows", label: tx("Rows") },
              { value: "columns", label: tx("Columns") },
            ]}
            onChange={(orientation) => setOptions((current) => ({ ...current, orientation }))}
          />
          <p className="text-xs leading-relaxed text-[var(--sit-muted)]">
            {tx("Auto tries both directions and keeps the smaller result.")}
          </p>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-[var(--sit-ink)]">{tx("Decimal precision")}</p>
          <ChoiceRow
            label={tx("Decimal precision")}
            value={options.precision}
            options={PRECISIONS.map((item) => ({ value: item.value, label: tx(item.label) }))}
            onChange={(precision) => setOptions((current) => ({ ...current, precision }))}
          />
        </div>

        <button
          type="button"
          onClick={() => void build()}
          disabled={!source || busy}
          className="min-h-11 rounded-lg bg-[var(--sit-accent)] px-4 text-sm font-semibold text-white hover:bg-[var(--sit-accent-hover)] disabled:opacity-50"
        >
          {busy ? tx("Building emblem…") : tx("Create emblem")}
        </button>

        {error && <p className="text-sm text-red-600">{error}</p>}
      </section>

      <section className="flex flex-col gap-3">
        <div className="rounded-xl border border-[var(--sit-line)] bg-[var(--sit-surface)] p-4">
          <div className="mb-3 flex items-center justify-between gap-3">
            <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--sit-muted)]">
              {tx("SVG preview")}
            </span>
            <h2 className="text-sm font-semibold text-[var(--sit-ink)]">
              {result ? `${tx(result.orientation)} ${tx("conversion")}` : tx("Your emblem will appear here.")}
            </h2>
          </div>
          <div className="grid aspect-square w-full place-items-center overflow-hidden rounded-lg bg-[repeating-conic-gradient(#eef0f2_0_25%,#ffffff_0_50%)] bg-[length:18px_18px]">
            {result ? (
              <div className="size-full [&>svg]:size-full" dangerouslySetInnerHTML={{ __html: result.svg }} />
            ) : (
              <span className="text-sm text-[var(--sit-muted)]">512 × 512</span>
            )}
          </div>

          {result && (
            <div className={`mt-3 rounded-lg p-3 ${tooLarge ? "bg-red-50" : "bg-emerald-50"}`}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <strong className={`block text-sm ${tooLarge ? "text-red-700" : "text-emerald-800"}`}>
                    {tooLarge ? tx("Too large") : tx("Within estimated limit")}
                  </strong>
                  <span className="block text-xs tabular-nums text-[var(--sit-muted)]">
                    {result.encodedLength.toLocaleString()} / {EMBLEM_PAYLOAD_LIMIT.toLocaleString()} {tx("bytes")}
                  </span>
                </div>
                <span className="text-xs font-semibold tabular-nums text-[var(--sit-muted)]">
                  {Math.round(percent)}%
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/70">
                <i
                  className={`block h-full rounded-full ${tooLarge ? "bg-red-500" : "bg-emerald-500"}`}
                  style={{ width: `${percent}%` }}
                />
              </div>
            </div>
          )}

          <p className="mt-3 text-xs leading-relaxed text-[var(--sit-muted)]">
            {tx("Conversion method based on")}{" "}
            <strong className="text-[var(--sit-ink)]">Emblem Helper 1.1</strong> {tx("by Flashback-GTA.")}{" "}
            <a
              href="https://www.youtube.com/watch?v=bGI88KDaKmY"
              target="_blank"
              rel="noreferrer"
              className="font-semibold underline underline-offset-2"
            >
              {tx("Original help / demo ↗")}
            </a>
          </p>
        </div>

        <div className="rounded-xl border border-[var(--sit-line)] bg-[var(--sit-surface)] p-4">
          <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-[var(--sit-muted)]">
            {tx("Social Club code")}
          </span>
          <h2 className="mt-1 text-sm font-semibold text-[var(--sit-ink)]">
            {tx("Generate the editor console payload.")}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[var(--sit-muted)]">
            {tx(
              "Only generate and run this on the official Rockstar Social Club emblem editor while signed into your own account. Rockstar can change the editor at any time.",
            )}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={generateCode}
              disabled={!result || tooLarge}
              className="min-h-11 rounded-lg bg-[var(--sit-accent)] px-4 text-sm font-semibold text-white hover:bg-[var(--sit-accent-hover)] disabled:opacity-50"
            >
              {tx("Generate code")}
            </button>
            <button
              type="button"
              onClick={() => void copyCode()}
              disabled={!code}
              className="min-h-11 rounded-lg px-4 text-sm font-semibold text-[var(--sit-ink)] ring-1 ring-[var(--sit-line)] hover:bg-[var(--sit-line)]/30 disabled:opacity-50"
            >
              {copied ? tx("Copied") : tx("Copy code")}
            </button>
          </div>

          <textarea
            readOnly
            value={code}
            aria-label={tx("Social Club console code")}
            placeholder={tx("Create an emblem, then generate the console payload here.")}
            className="mt-3 h-44 w-full resize-y rounded-lg border border-[var(--sit-line)] bg-[#0f0d15] p-3 font-mono text-[11px] leading-5 text-white/90 placeholder:text-white/35"
          />

          <p className="mt-3 text-xs leading-relaxed text-[var(--sit-muted)]">
            {tx("Open the Social Club emblem editor, press F12, paste the code into the console and run it. Use a crew you own. This tool is independent and is not affiliated with Rockstar Games or Take-Two Interactive.")}
          </p>
        </div>
      </section>
    </div>
  );
}
