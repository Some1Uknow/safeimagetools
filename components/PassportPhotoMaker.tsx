import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ToolDefinition } from "@/lib/tools";
import { editorText } from "@/lib/i18n/french-editor";
import { captureAnalyticsEvent, createAnalyticsId, getToolAnalyticsContext } from "@/lib/analytics";
import { downloadExportResult } from "@/lib/export";
import {
  MAX_COPIES,
  MAX_GAP_MM,
  MAX_MARGIN_MM,
  MAX_PHOTO_MM,
  MIN_GAP_MM,
  MIN_MARGIN_MM,
  MIN_PHOTO_MM,
  PRINT_DPI,
  PRINT_SIZE_PRESETS,
  SHEET_PRESETS,
  clamp,
  computeSheetLayout,
  formatInches,
  formatMm,
  getCenteredOffset,
  getCropView,
  matchPrintSizePreset,
  mmToPx,
  photoFilename,
  pxToMm,
  sheetFilename,
} from "@/lib/passport";
import type { SheetLayout } from "@/lib/passport";
import { addJpegResolution, canvasBlob, decodeImage, makeCanvas } from "@/lib/utilities/canvas";
import { Field, controlClass } from "./utilities/controls";

type Stage = "empty" | "ready";

const JPEG_QUALITY = 0.92;
const GUIDE_COLOR = "#b3b8c0";

function renderPhotoCanvas(
  bitmap: ImageBitmap,
  view: ReturnType<typeof getCropView>,
  widthPx: number,
  heightPx: number,
) {
  const { canvas, context } = makeCanvas(widthPx, heightPx);
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, widthPx, heightPx);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(
    bitmap,
    view.sourceX,
    view.sourceY,
    view.sourceWidth,
    view.sourceHeight,
    0,
    0,
    widthPx,
    heightPx,
  );
  return canvas;
}

/** Draw the untouched photo once per placed copy, so no copy is stretched or overlapped. */
function renderSheetCanvas(photo: HTMLCanvasElement, layout: SheetLayout, guides: boolean) {
  const { canvas, context } = makeCanvas(layout.sheetWidthPx, layout.sheetHeightPx);
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, layout.sheetWidthPx, layout.sheetHeightPx);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  for (const position of layout.positions) context.drawImage(photo, position.x, position.y);
  if (guides) {
    const hairline = Math.max(1, mmToPx(0.15));
    context.strokeStyle = GUIDE_COLOR;
    context.lineWidth = hairline;
    for (const position of layout.positions) {
      context.strokeRect(
        position.x + hairline / 2,
        position.y + hairline / 2,
        layout.photoWidthPx - hairline,
        layout.photoHeightPx - hairline,
      );
    }
  }
  return canvas;
}

function arrowStep(key: string) {
  if (key === "ArrowLeft") return [-1, 0] as const;
  if (key === "ArrowRight") return [1, 0] as const;
  if (key === "ArrowUp") return [0, -1] as const;
  if (key === "ArrowDown") return [0, 1] as const;
  return null;
}

interface NumberFieldProps {
  id: string;
  label: string;
  hint?: string;
  value: number;
  min: number;
  max: number;
  step: number;
  suffix: string;
  children?: React.ReactNode;
  onChange: (value: number) => void;
}

/** Keeps half-typed values readable while still committing only in-range numbers. */
function NumberField({ id, label, hint, value, min, max, step, suffix, children, onChange }: NumberFieldProps) {
  const [text, setText] = useState(String(value));

  useEffect(() => {
    setText((current) => (Number(current) === value ? current : String(value)));
  }, [value]);

  const commit = (raw: string) => {
    const parsed = Number(raw);
    const next = Number.isFinite(parsed) && raw.trim() !== "" ? clamp(parsed, min, max) : value;
    onChange(next);
    setText(String(next));
  };

  return (
    <Field label={label} hint={hint}>
      <span className="mt-1 flex items-center gap-2">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          aria-label={label}
          className={controlClass.replace("mt-1 ", "")}
          value={text}
          onChange={(event) => {
            const raw = event.currentTarget.value;
            setText(raw);
            const parsed = Number(raw);
            if (raw.trim() !== "" && Number.isFinite(parsed) && parsed >= min && parsed <= max) onChange(parsed);
          }}
          onBlur={(event) => commit(event.currentTarget.value)}
        />
        <span className="text-xs text-[var(--sit-muted)]">{suffix}</span>
        {children}
      </span>
    </Field>
  );
}

export function PassportPhotoMaker({
  task,
  passportHref = "/passport-size-photo",
  locale = "en",
}: {
  task: ToolDefinition;
  passportHref?: string;
  locale?: string;
}) {
  const tx = (text: string) => editorText(locale, text);
  const [stage, setStage] = useState<Stage>("empty");
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [widthMm, setWidthMm] = useState(35);
  const [heightMm, setHeightMm] = useState(45);
  const [sheetId, setSheetId] = useState(SHEET_PRESETS[0].id);
  const [copies, setCopies] = useState(4);
  const [marginMm, setMarginMm] = useState(3);
  const [gapMm, setGapMm] = useState(2);
  const [guides, setGuides] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [working, setWorking] = useState<"photo" | "sheet" | null>(null);

  const input = useRef<HTMLInputElement>(null);
  const select = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const preview = useRef<HTMLCanvasElement>(null);
  const bitmapRef = useRef<ImageBitmap | null>(null);
  const gesture = useRef<{ x: number; y: number; offsetX: number; offsetY: number } | null>(null);
  const attempt = useRef("");
  const context = useMemo(() => getToolAnalyticsContext(task), [task]);

  const sheetPreset = SHEET_PRESETS.find((preset) => preset.id === sheetId) ?? SHEET_PRESETS[0];
  const matchedPreset = matchPrintSizePreset(widthMm, heightMm);
  const aspect = widthMm / heightMm;
  const layout = useMemo(
    () =>
      computeSheetLayout({
        sheetWidthMm: sheetPreset.widthMm,
        sheetHeightMm: sheetPreset.heightMm,
        photoWidthMm: widthMm,
        photoHeightMm: heightMm,
        marginMm,
        gapMm,
        requestedCopies: copies,
        dpi: PRINT_DPI,
      }),
    [sheetPreset, widthMm, heightMm, marginMm, gapMm, copies],
  );

  const holdBitmap = useCallback((next: ImageBitmap | null) => {
    bitmapRef.current?.close();
    bitmapRef.current = next;
    setBitmap(next);
  }, []);

  const resetCrop = useCallback((image: ImageBitmap | null, ratio: number) => {
    setZoom(1);
    const centered = image ? getCenteredOffset(image.width, image.height, ratio, 1) : { offsetX: 0, offsetY: 0 };
    setOffset({ x: centered.offsetX, y: centered.offsetY });
  }, []);

  useEffect(() => {
    if (context) captureAnalyticsEvent("tool_viewed", context);
  }, [context]);

  useEffect(
    () => () => {
      bitmapRef.current?.close();
      bitmapRef.current = null;
    },
    [],
  );

  useEffect(() => {
    if (stage === "ready") heading.current?.focus();
  }, [stage]);

  // A new print size changes the frame ratio, so the frame is recentred on it.
  useEffect(() => {
    if (bitmap) resetCrop(bitmap, aspect);
  }, [bitmap, aspect, resetCrop]);

  // The preview shows the exact pixels that will be exported.
  useEffect(() => {
    const canvas = preview.current;
    if (!bitmap || !canvas) return;
    const view = getCropView(bitmap.width, bitmap.height, aspect, zoom, offset.x, offset.y);
    const rendered = renderPhotoCanvas(bitmap, view, layout.photoWidthPx, layout.photoHeightPx);
    canvas.width = rendered.width;
    canvas.height = rendered.height;
    canvas.getContext("2d")?.drawImage(rendered, 0, 0);
  }, [bitmap, aspect, zoom, offset.x, offset.y, layout.photoWidthPx, layout.photoHeightPx]);

  function clear() {
    holdBitmap(null);
    setStage("empty");
    setError(null);
    setDragging(false);
    setWorking(null);
    resetCrop(null, aspect);
  }

  function changeZoom(next: number) {
    if (!bitmap) return;
    setZoom(next);
    const view = getCropView(bitmap.width, bitmap.height, aspect, next, 0, 0);
    setOffset((previous) => ({
      x: clamp(previous.x, 0, Math.max(0, bitmap.width - view.sourceWidth)),
      y: clamp(previous.y, 0, Math.max(0, bitmap.height - view.sourceHeight)),
    }));
  }

  async function choose(files: FileList | File[]) {
    clear();
    if (files.length !== 1) {
      setError(tx("Choose one photo at a time."));
      return;
    }
    const file = files[0];
    if (!file.size) {
      setError(tx("This file is empty. Choose another photo."));
      captureAnalyticsEvent("upload_failed", {
        ...context,
        failure_category: "invalid_image",
        stage: "file_selection",
        result: "failure",
      });
      return;
    }
    attempt.current = createAnalyticsId();
    const ids = { task_attempt_id: attempt.current };
    captureAnalyticsEvent("upload_started", { ...context, ...ids });
    captureAnalyticsEvent("file_uploaded", {
      ...context,
      ...ids,
      input_format: file.type || "unknown",
      result: "success",
    });
    try {
      const decoded = await decodeImage(file);
      holdBitmap(decoded);
      setStage("ready");
      captureAnalyticsEvent("image_loaded", { ...context, ...ids, input_format: file.type || "unknown" });
    } catch (failure) {
      holdBitmap(null);
      const message =
        failure instanceof Error
          ? failure.message
          : tx("This photo could not be read. Choose another JPG, PNG or WebP image.");
      captureAnalyticsEvent("upload_failed", {
        ...context,
        ...ids,
        failure_category: "image_decode_error",
        stage: "image_decode",
        result: "failure",
      });
      setError(message);
    }
  }

  function beginGesture(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!bitmap) return;
    const view = getCropView(bitmap.width, bitmap.height, aspect, zoom, offset.x, offset.y);
    gesture.current = { x: event.clientX, y: event.clientY, offsetX: view.sourceX, offsetY: view.sourceY };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveGesture(event: React.PointerEvent<HTMLCanvasElement>) {
    if (!bitmap || !gesture.current) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (!rect.width) return;
    const view = getCropView(bitmap.width, bitmap.height, aspect, zoom, 0, 0);
    const perCssPixel = view.sourceWidth / rect.width;
    setOffset({
      x: clamp(
        gesture.current.offsetX - (event.clientX - gesture.current.x) * perCssPixel,
        0,
        Math.max(0, bitmap.width - view.sourceWidth),
      ),
      y: clamp(
        gesture.current.offsetY - (event.clientY - gesture.current.y) * perCssPixel,
        0,
        Math.max(0, bitmap.height - view.sourceHeight),
      ),
    });
  }

  function endGesture(event: React.PointerEvent<HTMLCanvasElement>) {
    gesture.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function nudge(event: React.KeyboardEvent<HTMLCanvasElement>) {
    if (!bitmap) return;
    const step = arrowStep(event.key);
    if (!step) return;
    event.preventDefault();
    const view = getCropView(bitmap.width, bitmap.height, aspect, zoom, offset.x, offset.y);
    const distance = Math.max(1, Math.round(view.sourceWidth * 0.02));
    setOffset({
      x: clamp(view.sourceX + step[0] * distance, 0, Math.max(0, bitmap.width - view.sourceWidth)),
      y: clamp(view.sourceY + step[1] * distance, 0, Math.max(0, bitmap.height - view.sourceHeight)),
    });
  }

  function reportExportFailure(failure: unknown, kind: "photo" | "sheet", ids: { task_attempt_id: string; export_id: string }) {
    captureAnalyticsEvent("export_failed", {
      ...context,
      ...ids,
      stage: "export",
      output_format: "jpeg",
      failure_category: "canvas_error",
      result: "failure",
    });
    setError(
      failure instanceof Error
        ? failure.message
        : tx(`The browser could not build the ${kind === "photo" ? "photo" : "print sheet"}. Try again.`),
    );
  }

  async function buildPhoto() {
    if (!bitmap) throw new Error(tx("Choose a photo first."));
    const view = getCropView(bitmap.width, bitmap.height, aspect, zoom, offset.x, offset.y);
    const canvas = renderPhotoCanvas(bitmap, view, layout.photoWidthPx, layout.photoHeightPx);
    const blob = await addJpegResolution(await canvasBlob(canvas, "image/jpeg", JPEG_QUALITY), PRINT_DPI);
    return { canvas, blob };
  }

  async function exportPhoto() {
    if (!bitmap || working) return;
    setError(null);
    setWorking("photo");
    const ids = { task_attempt_id: attempt.current, export_id: createAnalyticsId() };
    captureAnalyticsEvent("export_started", { ...context, ...ids, stage: "export", output_format: "jpeg" });
    try {
      const { canvas, blob } = await buildPhoto();
      const filename = photoFilename(canvas.width, canvas.height);
      downloadExportResult({
        blob,
        width: canvas.width,
        height: canvas.height,
        format: "jpeg",
        mimeType: "image/jpeg",
        filename,
      });
      captureAnalyticsEvent("export_completed", {
        ...context,
        ...ids,
        stage: "export",
        output_format: "jpeg",
        output_width: canvas.width,
        output_height: canvas.height,
        output_bytes: blob.size,
        result: "success",
      });
      captureAnalyticsEvent("download_clicked", { ...context, ...ids, output_format: "jpeg", download_click_index: 1 });
    } catch (failure) {
      reportExportFailure(failure, "photo", ids);
    } finally {
      setWorking(null);
    }
  }

  async function exportSheet() {
    if (!bitmap || working || !layout.possible) return;
    setError(null);
    setWorking("sheet");
    const ids = { task_attempt_id: attempt.current, export_id: createAnalyticsId() };
    captureAnalyticsEvent("export_started", { ...context, ...ids, stage: "export", output_format: "jpeg" });
    try {
      const { canvas: photo } = await buildPhoto();
      const canvas = renderSheetCanvas(photo, layout, guides);
      const blob = await addJpegResolution(await canvasBlob(canvas, "image/jpeg", JPEG_QUALITY), PRINT_DPI);
      const filename = sheetFilename(sheetId, layout.placed);
      downloadExportResult({
        blob,
        width: canvas.width,
        height: canvas.height,
        format: "jpeg",
        mimeType: "image/jpeg",
        filename,
      });
      captureAnalyticsEvent("export_completed", {
        ...context,
        ...ids,
        stage: "export",
        output_format: "jpeg",
        output_width: canvas.width,
        output_height: canvas.height,
        output_bytes: blob.size,
        result: "success",
      });
      captureAnalyticsEvent("download_clicked", { ...context, ...ids, output_format: "jpeg", download_click_index: 2 });
    } catch (failure) {
      reportExportFailure(failure, "sheet", ids);
    } finally {
      setWorking(null);
    }
  }

  const capacityMessage = !layout.possible
    ? tx("No copy fits on this sheet at the current size, margin and spacing. Reduce the margin or spacing, or choose a larger sheet.")
    : !layout.fits
      ? tx(`You asked for ${layout.requested} ${layout.requested === 1 ? "copy" : "copies"}, but only ${layout.placed} fit. The sheet holds ${layout.capacity}. Nothing is cropped, stretched or overlapped to reach the number you asked for.`)
      : tx(`${layout.placed} ${layout.placed === 1 ? "copy" : "copies"} on this sheet, with room for ${layout.capacity}.`);
  const ready = bitmap && stage === "ready";

  return (
    <section
      aria-label={tx("Passport photo maker")}
      className="bg-white"
      onDragOver={(event) => {
        event.preventDefault();
        if (!working) setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        if (!working) void choose(event.dataTransfer.files);
      }}
    >
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        aria-label={tx("Choose a photo")}
        data-clarity-mask="true"
        className="sr-only"
        onChange={(event) => {
          const files = event.currentTarget.files;
          if (files?.length) void choose(files);
          event.currentTarget.value = "";
        }}
      />

      {ready ? (
        <div className="grid gap-6 p-5 sm:p-8 lg:grid-cols-[1.05fr_0.95fr] lg:items-start">
          <div className="min-w-0">
            <h2 ref={heading} tabIndex={-1} className="text-xl font-semibold outline-none">
              {tx(`Position the crop for ${formatMm(widthMm)} × ${formatMm(heightMm)} mm`)}
            </h2>
            <p className="mt-2 text-sm leading-6 text-[var(--sit-muted)]">
              {tx("Drag the photo to move the frame, or focus the preview and use the arrow keys. The preview shows exactly the pixels that will be exported.")}
            </p>
            <div className="mt-4 flex items-center justify-center rounded-lg bg-[var(--sit-paper)] p-3">
              <canvas
                ref={preview}
                tabIndex={0}
                role="img"
                aria-label={tx("Crop preview")}
                data-testid="passport-preview"
                data-clarity-mask="true"
                onPointerDown={beginGesture}
                onPointerMove={moveGesture}
                onPointerUp={endGesture}
                onPointerCancel={endGesture}
                onKeyDown={nudge}
                className="max-h-72 w-auto max-w-full touch-none rounded border border-[var(--sit-line)] bg-white shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4264d8] sm:max-h-96"
              />
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <label className="flex min-h-11 flex-1 items-center gap-3 text-xs font-medium text-[var(--sit-muted)]">
                <span className="whitespace-nowrap">{tx(`Zoom · ${zoom.toFixed(2)}×`)}</span>
                <input
                  type="range"
                  min={1}
                  max={4}
                  step={0.05}
                  value={zoom}
                  aria-label={tx("Zoom")}
                  onChange={(event) => changeZoom(Number(event.currentTarget.value))}
                  className="w-full min-w-32 accent-[#4264d8]"
                />
              </label>
              <button
                type="button"
                onClick={() => resetCrop(bitmap, aspect)}
                className="inline-flex min-h-11 items-center text-sm text-[var(--sit-muted)] underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-[#4264d8]"
              >
                {tx("Reset crop")}
              </button>
              <button
                type="button"
                onClick={() => {
                  clear();
                  requestAnimationFrame(() => select.current?.focus());
                }}
                className="inline-flex min-h-11 items-center text-sm text-[var(--sit-muted)] underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-[#4264d8]"
              >
                {tx("Choose another photo")}
              </button>
            </div>
          </div>

          <div className="min-w-0">
            <fieldset>
              <legend className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--sit-muted)]">
                {tx("Print size")}
              </legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {PRINT_SIZE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={matchedPreset?.id === preset.id}
                    onClick={() => {
                      setWidthMm(preset.widthMm);
                      setHeightMm(preset.heightMm);
                      captureAnalyticsEvent("control_changed", {
                        ...context,
                        control_key: "print_size",
                        control_value: preset.id,
                      });
                    }}
                    className={`min-h-11 rounded border px-3 text-sm ${
                      matchedPreset?.id === preset.id
                        ? "border-[#4264d8] bg-[#eef2fd] font-semibold text-[#25408f]"
                        : "border-[var(--sit-control-line)] bg-white text-[var(--sit-ink)]"
                    } focus-visible:ring-2 focus-visible:ring-[#4264d8]`}
                  >
                    {tx(preset.shortLabel)}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <NumberField
                id="passport-photo-width"
                label={tx("Photo width")}
                value={widthMm}
                min={MIN_PHOTO_MM}
                max={MAX_PHOTO_MM}
                step={0.1}
                suffix="mm"
                onChange={setWidthMm}
              />
              <NumberField
                id="passport-photo-height"
                label={tx("Photo height")}
                value={heightMm}
                min={MIN_PHOTO_MM}
                max={MAX_PHOTO_MM}
                step={0.1}
                suffix="mm"
                onChange={setHeightMm}
              />
            </div>

            <fieldset className="mt-5">
              <legend className="text-xs font-semibold uppercase tracking-[0.08em] text-[var(--sit-muted)]">
                {tx("Print sheet")}
              </legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {SHEET_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    aria-pressed={sheetId === preset.id}
                    onClick={() => {
                      setSheetId(preset.id);
                      captureAnalyticsEvent("control_changed", {
                        ...context,
                        control_key: "sheet_size",
                        control_value: preset.id,
                      });
                    }}
                    className={`min-h-11 rounded border px-3 text-sm ${
                      sheetId === preset.id
                        ? "border-[#4264d8] bg-[#eef2fd] font-semibold text-[#25408f]"
                        : "border-[var(--sit-control-line)] bg-white text-[var(--sit-ink)]"
                    } focus-visible:ring-2 focus-visible:ring-[#4264d8]`}
                  >
                    {tx(preset.shortLabel)}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <NumberField
                id="passport-copies"
                label={tx("Copies")}
                value={copies}
                min={1}
                max={MAX_COPIES}
                step={1}
                suffix={tx("photos")}
                onChange={setCopies}
              />
              <NumberField
                id="passport-margin"
                label={tx("Margin")}
                value={marginMm}
                min={MIN_MARGIN_MM}
                max={MAX_MARGIN_MM}
                step={0.5}
                suffix="mm"
                onChange={setMarginMm}
              />
              <NumberField
                id="passport-spacing"
                label={tx("Spacing")}
                value={gapMm}
                min={MIN_GAP_MM}
                max={MAX_GAP_MM}
                step={0.5}
                suffix="mm"
                onChange={setGapMm}
              />
            </div>

            <label className="mt-3 flex min-h-11 items-center gap-3 text-sm text-[var(--sit-ink)]">
              <input
                type="checkbox"
                checked={guides}
                aria-label={tx("Add cut guides")}
                onChange={(event) => setGuides(event.currentTarget.checked)}
                className="h-5 w-5 accent-[#4264d8]"
              />
              {tx("Add thin cut guides around each photo")}
            </label>

            <p data-testid="passport-summary" className="mt-4 border-t border-[var(--sit-line)] pt-3 text-sm leading-6">
              {tx("One photo is")} <strong>{layout.photoWidthPx} × {layout.photoHeightPx} px</strong>{" "}
              ({tx(`${formatMm(widthMm)} × ${formatMm(heightMm)} mm, ${formatInches(widthMm, heightMm)}`)}).{" "}
              {tx("The sheet is")} <strong>{layout.sheetWidthPx} × {layout.sheetHeightPx} px</strong>{" "}
              {tx(`at ${PRINT_DPI} PPI.`)}
            </p>
            <p
              data-testid="passport-capacity"
              role={layout.possible ? undefined : "alert"}
              className={`mt-2 text-sm leading-6 ${layout.possible ? "text-[var(--sit-muted)]" : "text-[#a33b33]"}`}
            >
              {capacityMessage}
            </p>

            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <button
                type="button"
                disabled={working !== null}
                onClick={() => void exportPhoto()}
                data-testid="passport-download-photo"
                className="inline-flex min-h-11 flex-1 items-center justify-center border border-[var(--sit-control-line)] bg-white px-4 py-3 text-sm font-semibold text-[var(--sit-ink)] hover:bg-[var(--sit-paper)] disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-[#4264d8]"
              >
                {tx("Download single photo")}
              </button>
              <button
                type="button"
                disabled={working !== null || !layout.possible}
                onClick={() => void exportSheet()}
                data-testid="passport-download-sheet"
                className="inline-flex min-h-11 flex-1 items-center justify-center bg-[var(--sit-accent)] px-4 py-3 text-sm font-semibold text-white hover:bg-[var(--sit-accent-hover)] disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
              >
                {tx("Download print sheet")}
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-start gap-4">
              <svg
                viewBox={`0 0 ${sheetPreset.widthMm} ${sheetPreset.heightMm}`}
                role="img"
                aria-label={tx(`Print sheet preview: ${layout.placed} of ${layout.capacity} copies placed`)}
                data-testid="sheet-preview"
                data-copies={layout.placed}
                data-columns={layout.columns}
                data-rows={layout.rows}
                data-clarity-mask="true"
                className="h-auto w-32 shrink-0 rounded border border-[var(--sit-line)] bg-white"
              >
                <rect
                  x={0}
                  y={0}
                  width={sheetPreset.widthMm}
                  height={sheetPreset.heightMm}
                  fill="#ffffff"
                  stroke="#d5d8d2"
                  strokeWidth={0.6}
                />
                {layout.positions.map((position, index) => (
                  <rect
                    key={index}
                    x={pxToMm(position.x)}
                    y={pxToMm(position.y)}
                    width={pxToMm(layout.photoWidthPx)}
                    height={pxToMm(layout.photoHeightPx)}
                    fill="#e6eadf"
                    stroke={guides ? "#8f96a1" : "#c9cec6"}
                    strokeWidth={0.4}
                    strokeDasharray={guides ? "1.6 1.1" : undefined}
                  />
                ))}
              </svg>
              <p className="min-w-40 flex-1 text-xs leading-5 text-[var(--sit-muted)]">
                {tx("Proportional sheet preview.")}{" "}
                {tx(`${layout.columns} across, ${layout.rows} down. Print the download at 100% (actual size) with fit-to-page turned off, then measure the first copy with a ruler. Changing the margin or spacing changes how many copies fit.`)}
              </p>
            </div>

            {error && (
              <p role="alert" className="mt-4 text-sm leading-6 text-[#a33b33]">
                {error}
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="flex min-h-[320px] flex-col items-center justify-center p-5 text-center sm:min-h-[400px] sm:p-8">
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="mb-4 h-10 w-10 text-[#0f766e]"
          >
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <path d="M3 15l4-4 4 4 3-3 7 7" />
            <circle cx="15" cy="8" r="1.5" />
          </svg>
          <h2 data-upload-heading className="text-xl font-semibold sm:text-2xl">
            {dragging ? tx("Drop your photo here") : tx(task.uploadHeading ?? "")}
          </h2>
          <p className="mt-3 text-sm text-[var(--sit-muted)]">
            {tx("One JPG, PNG or WebP photo, up to 25 MB. You pick the print size, the sheet and the copies.")}
          </p>
          <button
            ref={select}
            type="button"
            onClick={() => input.current?.click()}
            className="mt-6 inline-flex min-h-11 items-center justify-center bg-[var(--sit-accent)] px-6 py-3 text-sm font-semibold text-white hover:bg-[var(--sit-accent-hover)] focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2"
          >
            {tx("Select photo")}
          </button>
          <p className="mt-4 text-xs text-[var(--sit-muted)]">
            {tx("Free. No account needed. The crop, the sheet and both downloads happen on this device. Need a plain")}{" "}
            <a href={passportHref} className="font-medium underline underline-offset-4">
              {tx("passport-size crop")}
            </a>
            ?
          </p>
          {error && (
            <p role="alert" className="mt-4 max-w-md text-sm leading-6 text-[#a33b33]">
              {error}
            </p>
          )}
        </div>
      )}

      <span role="status" aria-live="polite" className="sr-only">
        {working === "sheet" ? tx("Building your print sheet") : working === "photo" ? tx("Building your photo") : ""}
      </span>
      <noscript>
        <p className="p-5 text-sm">{tx("Enable JavaScript to crop a photo and build a print sheet in your browser.")}</p>
      </noscript>
    </section>
  );
}
