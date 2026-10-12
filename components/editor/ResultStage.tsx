"use client";
import { formatFileSize } from "../../lib/i18n/format";
import { useI18n } from "../i18n/I18nProvider";


import { useEffect, useState } from "react";
import type { ExportResult } from "@/lib/export";
import type { CompressionResult } from "@/lib/compress";
import type { ResizeResult } from "@/lib/resize";

interface ResultStageProps {
  result: ExportResult | CompressionResult | ResizeResult;
  onDownload: () => void;
  onEditAgain: () => void;
  onStartOver: () => void;
}



export function ResultStage({
  result,
  onDownload,
  onEditAgain,
  onStartOver,
}: ResultStageProps) {
  const { t, tx, link, locale } = useI18n();
  const formatBytes = (bytes: number) => formatFileSize(bytes, locale);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const compression = "compression" in result ? result.compression : null;
  const resize = "resize" in result ? result.resize : null;

  useEffect(() => {
    const url = URL.createObjectURL(result.blob);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
      setPreviewUrl(null);
    };
  }, [result]);

  const handleDownload = () => {
    onDownload();
  };

  return (
    <section className="flex min-h-0 flex-1 flex-col bg-[#f5f5f2]" aria-labelledby="result-title">
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-[#d9dad4] bg-white px-4 sm:px-6">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-[#555a54]">{t("m_6cf0130193e2de3b")}</p>
          <h1 id="result-title" className="mt-0.5 text-sm font-semibold text-[#252925]">{t("m_1d56a7d1bde8cb61")}</h1>
        </div>
        <button
          type="button"
          onClick={onStartOver}
          className="border border-[#d4d5cf] px-3 py-2 text-xs font-medium text-[#626760] transition-colors hover:bg-[#f0f1ed] hover:text-[#252925] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
        >{t("m_5eed7e9fc8f3cd68")}</button>
      </header>

      <div className="flex min-h-0 flex-1 flex-col items-center gap-3 overflow-auto px-4 py-3 md:gap-6 md:py-8 md:px-8">
        <div className="flex min-h-[120px] w-full max-w-[min(82vw,980px)] flex-1 items-center justify-center overflow-hidden">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt={t("m_1571d3095dcf289c")}
              className="max-h-full max-w-full object-contain shadow-[0_18px_42px_rgba(28,31,27,0.18)]"
            />
          ) : (
            <div className="h-48 w-72 animate-pulse bg-[#dedfd9]" aria-label={t("m_2158038765ccb30a")} />
          )}
        </div>

        <div className="flex w-full max-w-[420px] shrink-0 flex-col gap-3">
          {compression ? (
            <div className="space-y-2 text-center text-xs text-[#555a54]">
              <p className="text-base font-semibold tabular-nums text-[#252925]">
                {tx(formatBytes(compression.originalBytes))} <span className="px-1 text-[#a5a8a1]">→</span> {tx(formatBytes(compression.outputBytes))}
              </p>
              <p className="tabular-nums">{t("m_c9697dcd4c0225e1")}{tx(formatBytes(compression.targetBytes))} <span aria-hidden="true" className="px-1 text-[#a5a8a1]">•</span> {tx(result.format.toUpperCase())}</p>
              <p className="tabular-nums">
                {tx(compression.originalWidth)} × {tx(compression.originalHeight)}px
                {compression.resized && <> <span className="px-1 text-[#a5a8a1]">→</span> {tx(compression.outputWidth)} × {tx(compression.outputHeight)}px</>}
              </p>
              <p className="text-[#626760]">
                {tx(compression.alreadyUnderTarget
                  ? t("m_0b4dd9e9938b1642", { v0: formatBytes(compression.targetBytes) })
                  : compression.resized
                    ? "Dimensions reduced to meet the target."
                    : "Original dimensions preserved.")}
              </p>
            </div>
          ) : resize ? (
            <div className="space-y-2 text-center text-xs text-[#555a54]">
              <p className="text-base font-semibold tabular-nums text-[#252925]">
                {tx(resize.originalWidth)} × {tx(resize.originalHeight)}px
                <span className="px-1 text-[#a5a8a1]">→</span>
                {tx(resize.outputWidth)} × {tx(resize.outputHeight)}px
              </p>
              <p className="tabular-nums">{tx(result.format.toUpperCase())} <span aria-hidden="true" className="px-1 text-[#a5a8a1]">•</span>{" " + t("m_081538bdfad21fed")}</p>
            </div>
          ) : (
            <div className="flex items-center justify-center gap-3 text-xs tabular-nums text-[#555a54]">
              <span>{tx(result.width)} × {tx(result.height)}px</span>
              <span aria-hidden="true" className="h-1 w-1 rounded-full bg-[#a5a8a1]" />
              <span>{tx(result.format.toUpperCase())}</span>
            </div>
          )}
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-[452px] shrink-0 flex-col gap-3 px-4 pb-3">
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center justify-center gap-2 bg-[#1e211e] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#343832] active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
          >
            <svg aria-hidden="true" className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v12m0 0 4.5-4.5M12 15 7.5 10.5M5 20.5h14" />
            </svg>{t("m_3ac575dcce244f93")}</button>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm">
            <a
              href={link("/")}
              className="font-medium text-[#4d514c] underline decoration-[#b9bcb5] underline-offset-4 transition-colors hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]"
            >{t("m_76c5505ff2e27ef4")}</a>
            <button
              type="button"
              onClick={onEditAgain}
              className="font-medium text-[#4d514c] underline decoration-[#b9bcb5] underline-offset-4 transition-colors hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]"
            >{t("m_faa168c0dbfc9c9a")}</button>
            <button
              type="button"
              onClick={onStartOver}
              className="font-medium text-[#4d514c] underline decoration-[#b9bcb5] underline-offset-4 transition-colors hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]"
            >{t("m_9fa95aa540ff7133")}</button>
          </div>
      </div>
    </section>
  );
}
