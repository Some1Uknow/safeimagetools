"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createBatchArchive } from "@/lib/batch/archive";
import { captureAnalyticsEvent, createAnalyticsId, getToolAnalyticsContext, type AnalyticsErrorCategory } from "@/lib/analytics";
import { editorText } from "@/lib/i18n/french-editor";
import { SignatureSizeError } from "@/lib/utilities/image-processors";
import { processUtility } from "@/lib/utilities/process";
import type { UtilityImageFormat, UtilityOutput, UtilitySettings, UtilityToolId } from "@/lib/utilities/types";
import { utilityWorkspaceConfig } from "@/lib/utilities/workspace-config";
import { decodeImage, requireSourceImageFormat } from "@/lib/utilities/canvas";
import { drawBatchWatermark } from "@/lib/batch/watermark";
import { toBatchWatermarkSettings } from "@/lib/utilities/watermark-settings";
import {
  drawCircleCrop,
  getCircleCropOutputSize,
  getCircleCropValues,
  getMinimumCircleDiameterPercent,
} from "@/lib/circle-crop";
import type { ToolDefinition } from "@/lib/tools";
import { UtilitySettingsPanel } from "./utilities/UtilitySettingsPanel";
import { UploadZone } from "./editor/UploadZone";
import { TaskToolbar } from "./editor/TaskToolbar";

interface Props { task: ToolDefinition; locale?: string }
type WorkspaceStage = "upload" | "edit" | "result";

const COLLAGE_TEMPLATES = [
  { id: "grid", label: "Balanced grid", description: "An even 2 or 3 column layout" },
  { id: "row", label: "Photo strip", description: "Place photos side by side" },
  { id: "column", label: "Portrait stack", description: "Stack photos from top to bottom" },
  { id: "three-across", label: "Three across", description: "Three columns for a wider collage" },
];

function fileSize(bytes: number, locale: string) {
  if (locale === "fr") {
    const scale = bytes < 1024 ? 1 : bytes < 1048576 ? 1024 : 1048576;
    const unit = scale === 1 ? "o" : scale === 1024 ? "Ko" : "Mo";
    return (bytes / scale).toLocaleString("fr-FR", {maximumFractionDigits: 1}) + " " + unit;
  }
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10 * 1024 ? 1 : 0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function analyticsFormat(mimeType?: string): "jpeg" | "png" | "webp" | "avif" | "gif" | "pdf" | "zip" | "ico" | "text" | undefined {
  if (mimeType === "image/jpeg") return "jpeg";
  if (mimeType === "image/png") return "png";
  if (mimeType === "image/webp") return "webp";
  if (mimeType === "image/avif") return "avif";
  if (mimeType === "image/gif") return "gif";
  if (mimeType === "application/pdf") return "pdf";
  if (mimeType === "application/zip") return "zip";
  if (mimeType === "image/x-icon") return "ico";
  if (mimeType?.startsWith("text/")) return "text";
}

function analyticsInputFormat(file?: File) {
  const format = analyticsFormat(file?.type.toLowerCase());
  if (format) return format;
  const extension = file?.name.split(".").pop()?.toLowerCase();
  if (extension === "jpg" || extension === "jpeg") return "jpeg";
  if (["png", "webp", "avif", "gif", "pdf", "ico", "mp4", "webm", "mov"].includes(extension ?? "")) return extension;
  return "unknown";
}

function utilityErrorCategory(failure: unknown): AnalyticsErrorCategory {
  const message = failure instanceof Error ? failure.message.toLowerCase() : "";
  if (message.includes("dimension") || message.includes("size")) return "invalid_dimensions";
  if (message.includes("decode") || message.includes("read")) return "image_decode_error";
  if (message.includes("format") || message.includes("encode") || message.includes("canvas")) return "encoding_failure";
  return "unknown";
}


export function UtilityWorkspace({ task, locale = "en" }: Props) {
  const tx = (text: string) => editorText(locale, text);
  const id = task.utilityId as UtilityToolId;
  const workspaceConfig = utilityWorkspaceConfig[id];
  const initialSettings = () => id === "og-image-generator"
    ? { ...workspaceConfig.defaults, title: tx(String(workspaceConfig.defaults.title)) }
    : workspaceConfig.defaults;
  const inputRef = useRef<HTMLInputElement>(null);
  const previewImageRef = useRef<HTMLImageElement>(null);
  const faceEffectCanvasRef = useRef<HTMLCanvasElement>(null);
  const watermarkPreviewCanvasRef = useRef<HTMLCanvasElement>(null);
  const circleCropPreviewRef = useRef<HTMLCanvasElement>(null);
  const previewFrameRef = useRef<HTMLDivElement>(null);
  const activeControllerRef = useRef<AbortController | null>(null);
  const zipControllerRef = useRef<AbortController | null>(null);
  const activeJobRef = useRef(0);
  const zipJobRef = useRef(0);
  const mountedRef = useRef(true);
  const [previewBounds, setPreviewBounds] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  const [sourceDimensions, setSourceDimensions] = useState<{ width: number; height: number } | null>(null);
  const [files, setFilesState] = useState<File[]>([]);
  const [pairFiles, setPairFiles] = useState<(File | null)[]>([null, null]);
  const [settings, setSettingsState] = useState<UtilitySettings>(initialSettings);
  useEffect(() => {
    if (id !== "resize-pixels-kb" || new URLSearchParams(window.location.search).get("preset") !== "jpg-50kb") return;
    setSettingsState((current) => ({ ...current, outputFormat: "jpeg", maxBytes: 50_000 }));
  }, [id]);

  const [results, setResults] = useState<UtilityOutput[]>([]);
  const [resultUrls, setResultUrls] = useState<string[]>([]);
  const [signatureArchive, setSignatureArchive] = useState<{ source: Blob; url: string } | null>(null);
  const [zipUrl, setZipUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [zipBusy, setZipBusy] = useState(false);
  const [progress, setProgress] = useState({ completed: 0, total: 0 });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [stage, setStage] = useState<WorkspaceStage>(() => id === "og-image-generator" ? "edit" : "upload");
  const filePickerModeRef = useRef<"replace" | "append">("replace");
  const [previewResource, setPreviewResource] = useState<{ file: File; url: string } | null>(null);
  const [previewUnavailableFor, setPreviewUnavailableFor] = useState<File | null>(null);
  const [watermarkLogo, setWatermarkLogo] = useState<File | null>(null);
  const [watermarkPreviewError, setWatermarkPreviewError] = useState<string | null>(null);
  const [collageCount, setCollageCount] = useState(2);
  const [collageSlots, setCollageSlots] = useState<(File | null)[]>([null, null]);
  const [collageSourceFormatResult, setCollageSourceFormatResult] = useState<{ files: File[]; formats: UtilityImageFormat[] } | null>(null);
  const [collageSlotUrls, setCollageSlotUrls] = useState<(string | null)[]>([]);
  const [pairSlotUrls, setPairSlotUrls] = useState<(string | null)[]>([]);
  const pointerGestureRef = useRef<{ pointerId: number; mode: "draw" | "move" | "resize"; startX: number; startY: number; x: number; y: number; width: number; height: number } | null>(null);
  const circleGestureRef = useRef<{
    pointerId: number;
    mode: "move" | "resize";
    startX: number;
    startY: number;
    startCenterX: number;
    startCenterY: number;
    startDiameter: number;
    centerClientX: number;
    centerClientY: number;
    startDistance: number;
  } | null>(null);
  const loadedFilesRef = useRef(new Set<File>());
  const taskAttemptIdRef = useRef<string | null>(null);
  const exportIdRef = useRef<string | null>(null);
  const resultViewedExportRef = useRef<string | null>(null);
  const zipExportIdRef = useRef<string | null>(null);
  const zipDownloadIndexRef = useRef(0);
  const context = useMemo(() => getToolAnalyticsContext(task), [task]);
  const previewFile = files[0];
  const previewUrl = previewResource && previewResource.file === previewFile ? previewResource.url : null;
  const isMultiple = workspaceConfig.multiple;
  const maxAllowed = workspaceConfig.maxFiles;
  const minRequired = workspaceConfig.minFiles ?? 1;
  const titleId = `${id}-workspace-title`;
  const collageSourceFormats = collageSourceFormatResult?.files === files ? collageSourceFormatResult.formats : null;
  const collageFormatsReady = collageSourceFormats !== null && collageSourceFormats.length === files.length;
  const collageDefaultFormat = collageFormatsReady && files.length > 0 && collageSourceFormats!.every((format) => format === collageSourceFormats![0])
    ? collageSourceFormats![0]
    : null;
  const collageNeedsFormatChoice = id === "photo-collage" && collageFormatsReady && files.length > 1 && !collageDefaultFormat && String(settings.outputFormat ?? "auto") === "auto";
  const collageOutputFormat = String(settings.outputFormat ?? "auto") === "auto" ? collageDefaultFormat : String(settings.outputFormat);
  const collagePreviewTransparent = settings.backgroundMode === "transparent" && collageOutputFormat !== "jpeg";
  const ready = id === "og-image-generator" || (id === "combine-images"
    ? pairFiles.every(Boolean)
    : id === "photo-collage"
      ? collageSlots.length === collageCount && collageSlots.length >= 2 && collageSlots.every(Boolean) && collageFormatsReady && !collageNeedsFormatChoice
      : id === "watermark-image"
        ? files.length >= minRequired && (String(settings.text ?? "").trim().length > 0 || Boolean(watermarkLogo))
      : files.length >= minRequired);

  const trackFileSelection = useCallback((selected: File[], uploadMethod: "file_picker" | "drag_drop") => {
    if (!context || selected.length === 0) return;
    const formats = selected.map(analyticsInputFormat);
    const inputFormat = formats.every((format) => format === formats[0]) ? formats[0] : undefined;
    const properties = {
      ...context,
      file_count: selected.length,
      processing_mode: selected.length > 1 ? "batch" as const : "client" as const,
      upload_method: uploadMethod,
      ...(inputFormat ? { input_format: inputFormat } : {}),
    };
    captureAnalyticsEvent("upload_started", properties, true);
    captureAnalyticsEvent("file_uploaded", { ...properties, result: "success" }, true);
  }, [context]);

  const markImageLoaded = useCallback((file: File | undefined) => {
    if (!context || !file || loadedFilesRef.current.has(file)) return;
    loadedFilesRef.current.add(file);
    captureAnalyticsEvent("image_loaded", {
      ...context,
      file_count: 1,
      processing_mode: "client",
      input_format: analyticsInputFormat(file),
      result: "success",
    }, true);
  }, [context]);

  useEffect(() => {
    if (stage !== "result" || results.length === 0 || !context || !exportIdRef.current) return;
    if (resultViewedExportRef.current === exportIdRef.current) return;
    resultViewedExportRef.current = exportIdRef.current;
    const firstResult = results[0];
    const selectedCount = id === "combine-images" ? pairFiles.filter(Boolean).length : id === "photo-collage" ? collageSlots.filter(Boolean).length : files.length;
    captureAnalyticsEvent("result_viewed", {
      ...context,
      task_attempt_id: taskAttemptIdRef.current ?? undefined,
      export_id: exportIdRef.current,
      file_count: selectedCount,
      processing_mode: selectedCount > 1 ? "batch" : "client",
      output_format: analyticsFormat(firstResult?.mimeType),
      result: "success",
    }, true);
  }, [collageSlots, context, files.length, id, pairFiles, results, stage]);

  useEffect(() => {
    if (!previewFile) { setPreviewResource(null); return; }
    const url = URL.createObjectURL(previewFile);
    setPreviewResource({ file: previewFile, url });
    return () => URL.revokeObjectURL(url);
  }, [previewFile]);

  useEffect(() => {
    setSourceDimensions(null);
  }, [previewFile]);

  useEffect(() => {
    const urls = collageSlots.map((file) => file ? URL.createObjectURL(file) : null);
    setCollageSlotUrls(urls);
    return () => urls.forEach((url) => { if (url) URL.revokeObjectURL(url); });
  }, [collageSlots]);

  useEffect(() => {
    if (id !== "photo-collage") {
      setCollageSourceFormatResult(null);
      return;
    }
    if (!files.length) {
      setCollageSourceFormatResult({ files, formats: [] });
      return;
    }
    let current = true;
    setCollageSourceFormatResult(null);
    void Promise.all(files.map(requireSourceImageFormat)).then((formats) => {
      if (current) setCollageSourceFormatResult({ files, formats });
    }).catch(() => {
      if (current) setCollageSourceFormatResult({ files, formats: [] });
    });
    return () => { current = false; };
  }, [files, id]);

  useEffect(() => {
    const urls = pairFiles.map((file) => file ? URL.createObjectURL(file) : null);
    setPairSlotUrls(urls);
    return () => urls.forEach((url) => { if (url) URL.revokeObjectURL(url); });
  }, [pairFiles]);

  useEffect(() => {
    if (context) captureAnalyticsEvent("tool_viewed", context);
  }, [context]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      activeControllerRef.current?.abort();
      zipControllerRef.current?.abort();
      activeJobRef.current += 1;
      zipJobRef.current += 1;
    };
  }, []);

  useEffect(() => {
    if (stage === "upload") return;
    const scrollY = window.scrollY;
    const html = document.documentElement;
    const body = document.body;
    const previousHtmlOverflow = html.style.overflow;
    const previousBodyOverflow = body.style.overflow;
    html.style.overflow = "hidden";
    body.style.overflow = "hidden";
    return () => {
      html.style.overflow = previousHtmlOverflow;
      body.style.overflow = previousBodyOverflow;
      window.scrollTo(0, scrollY);
    };
  }, [stage]);

  useEffect(() => {
    const urls = results.map((item) => URL.createObjectURL(item.blob));
    setResultUrls(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [results]);

  // Firefox on macOS can open WebP instead of saving it. Package only the validated result.
  useEffect(() => {
    const source = results[0]?.blob;
    if (id !== "signature-resizer" || stage !== "result" || source?.type !== "image/webp") return;
    const controller = new AbortController();
    let url: string | undefined;
    void createBatchArchive([{ name: "signature.webp", blob: source }], { signal: controller.signal })
      .then((archive) => {
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(archive);
        setSignatureArchive({ source, url });
      })
      .catch(() => { /* The original download remains available. */ });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
      setSignatureArchive(null);
    };
  }, [id, results, stage]);

  useEffect(() => () => { if (zipUrl) URL.revokeObjectURL(zipUrl); }, [zipUrl]);

  useEffect(() => {
    const image = previewImageRef.current;
    const frame = previewFrameRef.current;
    if (!image || !frame) { setPreviewBounds(null); return; }
    const update = () => {
      const imageBox = image.getBoundingClientRect();
      const frameBox = frame.getBoundingClientRect();
      setPreviewBounds({ left: imageBox.left - frameBox.left, top: imageBox.top - frameBox.top, width: imageBox.width, height: imageBox.height });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(image);
    observer.observe(frame);
    return () => observer.disconnect();
  }, [previewUrl, id, results.length, stage]);

  useEffect(() => {
    if (id !== "blur-face") return;
    const image = previewImageRef.current;
    const canvas = faceEffectCanvasRef.current;
    if (!image || !canvas || !image.complete || !image.naturalWidth || !image.naturalHeight) return;

    const x = Math.max(0, Math.min(100, Number(settings.x ?? 25)));
    const y = Math.max(0, Math.min(100, Number(settings.y ?? 20)));
    const width = Math.max(1, Math.min(100 - x, Number(settings.width ?? 30)));
    const height = Math.max(1, Math.min(100 - y, Number(settings.height ?? 35)));
    const sx = image.naturalWidth * x / 100;
    const sy = image.naturalHeight * y / 100;
    const sw = image.naturalWidth * width / 100;
    const sh = image.naturalHeight * height / 100;
    const mode = String(settings.mode ?? "pixelate");
    const strength = Math.max(1, Number(settings.strength ?? 12));
    const context = canvas.getContext("2d");
    if (!context) return;

    if (mode === "blur") {
      // Keep preview memory bounded while scaling blur to match the source-pixel radius.
      const scale = Math.min(1, 900 / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.ceil(sw * scale));
      canvas.height = Math.max(1, Math.ceil(sh * scale));
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.filter = `blur(${Math.max(0.5, strength * scale)}px)`;
      context.drawImage(image, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      context.filter = "none";
      canvas.style.imageRendering = "auto";
    } else {
      canvas.width = Math.max(1, Math.ceil(sw / strength));
      canvas.height = Math.max(1, Math.ceil(sh / strength));
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.imageSmoothingEnabled = false;
      context.drawImage(image, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
      canvas.style.imageRendering = "pixelated";
    }
  }, [id, previewUrl, stage, settings.x, settings.y, settings.width, settings.height, settings.mode, settings.strength, previewBounds?.width, previewBounds?.height]);

  useEffect(() => {
    if (id !== "watermark-image") return;
    const canvas = watermarkPreviewCanvasRef.current;
    const text = String(settings.text ?? "").trim();
    if (!canvas || !previewFile || !previewBounds?.width || !previewBounds.height || (!text && !watermarkLogo)) {
      if (canvas) canvas.width = canvas.height = 0;
      setWatermarkPreviewError(null);
      return;
    }
    let cancelled = false;
    let source: ImageBitmap | null = null;
    let logo: ImageBitmap | null = null;
    const render = async () => {
      try {
        source = await decodeImage(previewFile);
        if (cancelled) return;
        if (watermarkLogo) {
          logo = await decodeImage(watermarkLogo);
          if (cancelled) return;
        }
        const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
        const width = Math.max(1, Math.round(previewBounds.width * ratio));
        const height = Math.max(1, Math.round(previewBounds.height * ratio));
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext("2d");
        if (!context) throw new Error(tx("This browser could not prepare the watermark preview."));
        context.drawImage(source, 0, 0, width, height);
        drawBatchWatermark(context, width, height, toBatchWatermarkSettings(settings, Boolean(watermarkLogo)), logo);
        if (!cancelled) setWatermarkPreviewError(null);
      } catch (failure) {
        if (!cancelled) setWatermarkPreviewError(failure instanceof Error ? failure.message : tx("The watermark preview could not be created."));
      } finally {
        source?.close();
        logo?.close();
      }
    };
    void render();
    return () => {
      cancelled = true;
      source?.close();
      logo?.close();
      canvas.width = canvas.height = 0;
    };
  }, [id, previewFile, previewBounds?.left, previewBounds?.top, previewBounds?.width, previewBounds?.height, watermarkLogo, settings.text, settings.position, settings.color, settings.opacity, settings.scale, settings.tiled]);

  useEffect(() => {
    if (id !== "circle-crop" || !sourceDimensions || !previewBounds) return;
    const image = previewImageRef.current;
    const canvas = circleCropPreviewRef.current;
    if (!image || !canvas || !image.complete || !image.naturalWidth || !image.naturalHeight) return;
    const values = getCircleCropValues(settings, sourceDimensions.width, sourceDimensions.height);
    const scale = Math.min(previewBounds.width / sourceDimensions.width, previewBounds.height / sourceDimensions.height);
    const side = Math.min(sourceDimensions.width, sourceDimensions.height) * scale * values.diameter / 100;
    if (!Number.isFinite(side) || side < 1) return;
    const ratio = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    const renderedSize = Math.max(1, Math.round(side * ratio));
    canvas.width = renderedSize;
    canvas.height = renderedSize;
    const context = canvas.getContext("2d");
    if (!context) return;
    drawCircleCrop(context, image, values, sourceDimensions.width, sourceDimensions.height, renderedSize);
  }, [id, previewUrl, stage, previewBounds?.left, previewBounds?.top, previewBounds?.width, previewBounds?.height, sourceDimensions?.width, sourceDimensions?.height, settings]);

  const focusSignatureError = useCallback((element: HTMLParagraphElement | null) => element?.focus(), []);
  const setSettings = useCallback((patch: UtilitySettings) => {
    if (id === "signature-resizer") setError(null);
    setSettingsState((current) => ({ ...current, ...patch }));
  }, [id]);

  const chooseFiles = useCallback((incoming: File[], options: { append?: boolean; stage?: WorkspaceStage } = {}) => {
    zipControllerRef.current?.abort();
    zipControllerRef.current = null;
    zipJobRef.current += 1;
    setZipBusy(false);
    if (activeControllerRef.current) {
      activeControllerRef.current.abort();
      activeControllerRef.current = null;
      activeJobRef.current += 1;
      setBusy(false);
    }
    setError(null);
    setNotice(null);
    setResults([]);
    setZipUrl(null);
    if (options.append) incoming = [...files, ...incoming];
    if (incoming.length > maxAllowed) {
      setError(tx(`Choose up to ${maxAllowed} ${maxAllowed === 1 ? "file" : "files"} for this tool.`));
      incoming = incoming.slice(0, maxAllowed);
    }
    if (id === "combine-images" && incoming.length > 2) incoming = incoming.slice(0, 2);
    setFilesState(incoming);
    setStage(options.stage ?? (incoming.length || id === "og-image-generator" ? "edit" : stage));
    return incoming;
  }, [files, id, maxAllowed, stage]);

  const selectIncomingFiles = useCallback((incoming: File[], append = false, uploadMethod: "file_picker" | "drag_drop" = "file_picker") => {
    if (incoming.length === 0) return;
    if (id === "combine-images") {
      if (incoming.length > 2) {
        setError(locale === "fr" ? "Sélectionnez deux images à la fois." : "Choose two images at a time.");
        return;
      }
      const selected = incoming.length === 1 && pairFiles.filter(Boolean).length === 1
        ? pairFiles.map(file => file ?? incoming[0])
        : incoming;
      setPairFiles([selected[0] ?? null, selected[1] ?? null]);
      chooseFiles(selected, { stage: "edit" });
      trackFileSelection(incoming, uploadMethod);
      return;
    }
    if (id === "photo-collage") {
      const selected = append ? [...files, ...incoming].slice(0, maxAllowed) : incoming.slice(0, maxAllowed);
      const count = Math.max(2, Math.min(9, selected.length));
      const slots = append ? [...collageSlots] : [] as (File | null)[];
      for (const file of append ? incoming : selected) {
        const emptyIndex = slots.findIndex((slot, index) => index < count && slot === null);
        if (emptyIndex >= 0) slots[emptyIndex] = file;
        else if (slots.length < count) slots.push(file);
      }
      setCollageCount(count);
      setCollageSlots([...slots.slice(0, count), ...Array.from({ length: Math.max(0, count - slots.length) }, () => null)]);
      chooseFiles(selected, { stage: "edit" });
      trackFileSelection(append ? incoming.slice(0, Math.max(0, maxAllowed - files.length)) : selected, uploadMethod);
      return;
    }
    const accepted = (append ? incoming.slice(0, Math.max(0, maxAllowed - files.length)) : incoming.slice(0, maxAllowed));
    chooseFiles(incoming, { append, stage: "edit" });
    trackFileSelection(accepted, uploadMethod);
  }, [chooseFiles, collageSlots, files, id, locale, maxAllowed, pairFiles, trackFileSelection]);

  const onFileInput = (event: React.ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    const append = filePickerModeRef.current === "append" && isMultiple;
    selectIncomingFiles(incoming, append, "file_picker");
    filePickerModeRef.current = "replace";
  };

  const openFilePicker = (mode: "replace" | "append" = "replace") => {
    filePickerModeRef.current = mode;
    if (inputRef.current) inputRef.current.value = "";
    inputRef.current?.click();
  };

  const process = async () => {
    if (!ready || busy) return;
    zipControllerRef.current?.abort();
    zipControllerRef.current = null;
    zipJobRef.current += 1;
    setZipBusy(false);
    setBusy(true);
    setError(null);
    setNotice(null);
    setResults([]);
    setZipUrl(null);
    const jobId = ++activeJobRef.current;
    const controller = new AbortController();
    activeControllerRef.current = controller;
    const selected = id === "combine-images" ? pairFiles as File[] : id === "photo-collage" ? collageSlots as File[] : files;
    setProgress({ completed: 0, total: selected.length });
    const attemptId = createAnalyticsId();
    const exportId = createAnalyticsId();
    taskAttemptIdRef.current = attemptId;
    exportIdRef.current = exportId;
    resultViewedExportRef.current = null;
    const inputFormat = analyticsInputFormat(selected[0]);
    const processingMode = selected.length > 1 ? "batch" as const : "client" as const;
    if (context) captureAnalyticsEvent("export_started", { ...context, task_attempt_id: attemptId, export_id: exportId, file_count: selected.length, processing_mode: processingMode, input_format: inputFormat });
    try {
      const outputs = await processUtility(id, {
        files: selected,
        asset: id === "watermark-image" ? watermarkLogo : null,
        settings,
        signal: controller.signal,
        onProgress: (completed, total) => { if (mountedRef.current && activeJobRef.current === jobId) setProgress({ completed, total }); },
      });
      if (!mountedRef.current || activeJobRef.current !== jobId || controller.signal.aborted) return;
      setResults(outputs);
      setStage("result");
      const saved = outputs[0];
      if (locale === "fr" && saved && id === "resize-cm-mm") {
        const framing = settings.fit === "cover" ? "Photo recadrée" : "Photo entière";
        const resolution = saved.blob.type === "image/webp" ? "Résolution non enregistrée dans le WebP" : "Résolution enregistrée";
        setNotice(`${framing}. ${resolution} · ${Math.round(Number(settings.dpi ?? 300))} PPP.`);
      } else if (locale === "fr" && saved && id === "resize-pixels-kb") {
        const limit = Number(settings.maxBytes) || Number(settings.maxKb ?? 500) * 1024;
        const message = saved.blob.size > limit ? "Le fichier dépasse la limite." :
          !Number(settings.maxBytes) && saved.blob.size < Number(settings.minKb ?? 1) * 1024 ? "Le fichier est sous le minimum." : "La limite de poids est respectée.";
        setNotice(`${message} ${saved.width} × ${saved.height} px · ${saved.blob.size.toLocaleString("fr")} octets.`);
      } else if (locale === "fr" && saved && id === "signature-resizer") {
        const target = Number(settings.targetKb ?? 20);
        setNotice(`La signature respecte la limite de ${target} Ko. ${saved.width} × ${saved.height} px · ${saved.blob.size.toLocaleString("fr")} octets.`);
      } else if (locale === "fr" && saved && id === "photo-collage") {
        const solid = saved.blob.type === "image/jpeg" || settings.backgroundMode === "solid";
        setNotice(solid
          ? `La couleur de fond choisie (${settings.background ?? "#ffffff"}) remplit les espaces entre les photos et les zones transparentes.`
          : "Les zones vides du collage restent transparentes.");
      } else if (locale === "fr" && saved?.notice && id === "circle-crop") {
        setNotice("Le format JPG ne gère pas la transparence. L’image est enregistrée en PNG pour que les coins restent transparents.");
      } else if (locale === "fr" && saved && id === "blur-face") {
        setNotice(saved.blob.type === "image/jpeg"
          ? "L’image conserve le format JPG et ses dimensions d’origine."
          : "L’image conserve les zones transparentes de l’original.");
      } else if (locale === "fr" && saved?.notice && id === "og-image-generator") {
        setNotice("La taille du texte a été réduite pour qu’il reste dans les marges.");
      } else setNotice(id === "combine-images" && locale === "fr" && outputs[0]?.notice
        ? "Le format JPG remplace les zones transparentes par la couleur de fond choisie."
        : outputs.map((item) => item.notice).filter(Boolean).join(" ") || null);
      if (context) captureAnalyticsEvent("export_completed", { ...context, task_attempt_id: attemptId, export_id: exportId, file_count: selected.length, processing_mode: processingMode, input_format: inputFormat, output_format: analyticsFormat(outputs[0]?.mimeType), output_bytes: outputs.reduce((sum, item) => sum + item.blob.size, 0), result: "success" });
    } catch (failure) {
      if (controller.signal.aborted || !mountedRef.current || activeJobRef.current !== jobId) return;
      const message = failure instanceof Error ? failure.message : tx("The tool could not create this result. Try another file or settings.");
      if (failure instanceof SignatureSizeError && locale === "fr") {
        setError(failure.actualBytes === undefined
          ? "Saisissez un nombre entier entre 1 et 10 000 Ko."
          : `Votre signature est trop lourde. Le fichier pèse ${failure.actualBytes.toLocaleString("fr")} octets pour une limite de ${failure.limitKb} Ko. Si le formulaire autorise des dimensions plus petites, recadrez la signature pour retirer les marges. N’augmentez la limite que si le formulaire le permet.`);
      } else if (id === "signature-resizer" && locale === "fr" && message.includes("cannot encode WEBP")) {
        setError("Ce navigateur ne peut pas enregistrer la signature au format WebP. Utilisez un autre navigateur ou choisissez un JPG ou un PNG si le formulaire le permet.");
      } else if (id === "combine-images" && locale === "fr" && message.includes("different formats")) {
        setError("Les formats diffèrent. Choisissez JPG, PNG ou WebP comme format de sortie.");
      } else if (id === "combine-images" && locale === "fr" && message.includes("canvas safety limit")) {
        setError("Le résultat serait trop grand. Réduisez la taille des images ou décochez « Assembler sans espace ».");
      } else {
        setError(tx(message));
      }
      if (context) captureAnalyticsEvent("export_failed", { ...context, task_attempt_id: attemptId, export_id: exportId, file_count: selected.length, processing_mode: processingMode, input_format: inputFormat, failure_category: utilityErrorCategory(failure), result: "failure" });
    } finally {
      if (activeControllerRef.current === controller) activeControllerRef.current = null;
      if (mountedRef.current && activeJobRef.current === jobId) setBusy(false);
    }
  };

  const makeZip = async () => {
    if (zipBusy || results.length < 2) return;
    const jobId = ++zipJobRef.current;
    const controller = new AbortController();
    const zipExportId = createAnalyticsId();
    zipExportIdRef.current = zipExportId;
    zipDownloadIndexRef.current = 0;
    zipControllerRef.current = controller;
    setZipBusy(true);
    setError(null);
    if (context) captureAnalyticsEvent("export_started", {
      ...context,
      export_id: zipExportId,
      file_count: results.length,
      processing_mode: "batch",
      output_format: "zip",
    }, true);
    try {
      const archive = await createBatchArchive(
        results.map((item) => ({ name: item.filename, blob: item.blob })),
        { signal: controller.signal },
      );
      if (controller.signal.aborted || !mountedRef.current || zipJobRef.current !== jobId) return;
      setZipUrl(URL.createObjectURL(archive));
      if (context) {
        const properties = {
          ...context,
          export_id: zipExportId,
          file_count: results.length,
          processing_mode: "batch" as const,
          output_format: "zip" as const,
          output_bytes: archive.size,
          result: "success" as const,
        };
        captureAnalyticsEvent("export_completed", properties, true);
        captureAnalyticsEvent("result_viewed", properties, true);
      }
    } catch (failure) {
      if (controller.signal.aborted || !mountedRef.current || zipJobRef.current !== jobId) return;
      setError(failure instanceof Error ? failure.message : tx("The ZIP could not be created. Download files individually."));
      if (context) captureAnalyticsEvent("export_failed", {
        ...context,
        export_id: zipExportId,
        file_count: results.length,
        processing_mode: "batch",
        output_format: "zip",
        failure_category: "encoding_failure",
        result: "failure",
      }, true);
    } finally {
      if (zipControllerRef.current === controller) zipControllerRef.current = null;
      if (mountedRef.current && zipJobRef.current === jobId) setZipBusy(false);
    }
  };

  const reset = () => {
    activeControllerRef.current?.abort();
    activeControllerRef.current = null;
    zipControllerRef.current?.abort();
    zipControllerRef.current = null;
    zipJobRef.current += 1;
    activeJobRef.current += 1;
    setBusy(false);
    setZipBusy(false);
    chooseFiles([]);
    setPairFiles([null, null]);
    setResults([]);
    setZipUrl(null);
    setError(null);
    setNotice(null);
    setProgress({ completed: 0, total: 0 });
    setSettingsState(initialSettings());
    setWatermarkLogo(null);
    setWatermarkPreviewError(null);
    setStage(id === "og-image-generator" ? "edit" : "upload");
    loadedFilesRef.current.clear();
    taskAttemptIdRef.current = null;
    exportIdRef.current = null;
    resultViewedExportRef.current = null;
    zipExportIdRef.current = null;
    zipDownloadIndexRef.current = 0;
    setCollageCount(2);
    setCollageSlots([null, null]);
    setPairFiles([null, null]);
    filePickerModeRef.current = "replace";
    pointerGestureRef.current = null;
    circleGestureRef.current = null;
    setSourceDimensions(null);
  };

  const chooseCollageSlot = (index: number, file: File | null) => {
    const next = collageSlots.slice(0, collageCount);
    next[index] = file;
    setCollageSlots(next);
    chooseFiles(next.filter((item): item is File => item !== null), { stage: "edit" });
    if (file) trackFileSelection([file], "file_picker");
  };

  const changeCollageCount = (count: number) => {
    const nextCount = Math.max(2, Math.min(9, count));
    setCollageCount(nextCount);
    const nextSlots = [...collageSlots.slice(0, nextCount), ...Array.from({ length: Math.max(0, nextCount - collageSlots.length) }, () => null)];
    setCollageSlots(nextSlots);
    chooseFiles(nextSlots.filter((item): item is File => item !== null), { stage: "edit" });
    setResults([]);
    setError(null);
  };

  const setFaceRectangle = (x: number, y: number, width: number, height: number) => {
    const safeWidth = Math.max(4, Math.min(100, width));
    const safeHeight = Math.max(4, Math.min(100, height));
    setSettings({ x: Math.max(0, Math.min(100 - safeWidth, x)), y: Math.max(0, Math.min(100 - safeHeight, y)), width: safeWidth, height: safeHeight });
  };

  const facePoint = (event: React.PointerEvent<HTMLElement>, clampToImage = false, allowOutsideImage = false) => {
    const image = previewImageRef.current;
    if (!image) return null;
    const bounds = image.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width * 100;
    const y = (event.clientY - bounds.top) / bounds.height * 100;
    if (!clampToImage && !allowOutsideImage && (x < 0 || x > 100 || y < 0 || y > 100)) return null;
    if (allowOutsideImage) return { x, y };
    return { x: Math.max(0, Math.min(100, x)), y: Math.max(0, Math.min(100, y)) };
  };

  const beginFaceGesture = (event: React.PointerEvent<HTMLElement>, mode: "draw" | "move" | "resize") => {
    if (id !== "blur-face" || busy || !event.isPrimary || event.button !== 0) return;
    // The resize target can sit beyond the image edge on a narrow preview.
    // Preserve its raw pointer delta; setFaceRectangle clamps the final region.
    const point = facePoint(event, mode !== "resize", mode === "resize");
    if (!point) return;
    event.preventDefault();
    const x = Number(settings.x ?? 25), y = Number(settings.y ?? 20), width = Number(settings.width ?? 30), height = Number(settings.height ?? 35);
    pointerGestureRef.current = { pointerId: event.pointerId, mode, startX: point.x, startY: point.y, x, y, width, height };
    // Capture on the stable preview frame, not the resize button. The handle
    // moves as the rectangle grows, which can otherwise cancel capture on
    // narrow images mid-drag.
    previewFrameRef.current?.setPointerCapture(event.pointerId);
    if (mode === "draw") setFaceRectangle(point.x, point.y, 4, 4);
  };

  const moveFaceGesture = (event: React.PointerEvent<HTMLDivElement>) => {
    const gesture = pointerGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const point = facePoint(event, gesture.mode !== "resize", gesture.mode === "resize");
    if (!point) return;
    const dx = point.x - gesture.startX, dy = point.y - gesture.startY;
    if (gesture.mode === "draw") {
      const left = Math.min(gesture.startX, point.x), top = Math.min(gesture.startY, point.y);
      setSettings({ x: left, y: top, width: Math.max(4, Math.abs(dx)), height: Math.max(4, Math.abs(dy)) });
    } else if (gesture.mode === "move") {
      setFaceRectangle(gesture.x + dx, gesture.y + dy, gesture.width, gesture.height);
    } else {
      setFaceRectangle(gesture.x, gesture.y, gesture.width + dx, gesture.height + dy);
    }
  };

  const endFaceGesture = (event: React.PointerEvent<HTMLDivElement>) => {
    const gesture = pointerGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    const point = facePoint(event, gesture.mode !== "resize", gesture.mode === "resize");
    if (point && gesture.mode === "draw") {
      const dx = point.x - gesture.startX, dy = point.y - gesture.startY;
      const left = Math.min(gesture.startX, point.x), top = Math.min(gesture.startY, point.y);
      setFaceRectangle(left, top, Math.max(4, Math.abs(dx)), Math.max(4, Math.abs(dy)));
    }
    pointerGestureRef.current = null;
    const captureTarget = previewFrameRef.current;
    if (captureTarget?.hasPointerCapture(event.pointerId)) captureTarget.releasePointerCapture(event.pointerId);
  };

  const getCircleCropDisplay = useCallback(() => {
    if (!sourceDimensions || !previewBounds || sourceDimensions.width < 1 || sourceDimensions.height < 1) return null;
    const scale = Math.min(
      previewBounds.width / sourceDimensions.width,
      previewBounds.height / sourceDimensions.height,
    );
    const imageWidth = sourceDimensions.width * scale;
    const imageHeight = sourceDimensions.height * scale;
    const left = previewBounds.left + (previewBounds.width - imageWidth) / 2;
    const top = previewBounds.top + (previewBounds.height - imageHeight) / 2;
    const values = getCircleCropValues(settings, sourceDimensions.width, sourceDimensions.height);
    const side = Math.min(imageWidth, imageHeight) * values.diameter / 100;
    const centerX = left + imageWidth * values.centerX / 100;
    const centerY = top + imageHeight * values.centerY / 100;
    const frame = previewFrameRef.current?.getBoundingClientRect();
    return {
      left,
      top,
      imageWidth,
      imageHeight,
      scale,
      side,
      centerX,
      centerY,
      centerClientX: (frame?.left ?? 0) + centerX,
      centerClientY: (frame?.top ?? 0) + centerY,
      leftEdge: centerX - side / 2,
      topEdge: centerY - side / 2,
      outputSize: getCircleCropOutputSize(values, sourceDimensions.width, sourceDimensions.height),
    };
  }, [previewBounds, settings, sourceDimensions]);

  const beginCircleGesture = (event: React.PointerEvent<HTMLElement>, mode: "move" | "resize") => {
    if (id !== "circle-crop" || busy || !event.isPrimary || event.button !== 0) return;
    const display = getCircleCropDisplay();
    if (!display || !sourceDimensions) return;
    if (mode === "move") {
      const frame = previewFrameRef.current?.getBoundingClientRect();
      const localX = event.clientX - (frame?.left ?? 0) - display.left;
      const localY = event.clientY - (frame?.top ?? 0) - display.top;
      if (localX < 0 || localY < 0 || localX > display.imageWidth || localY > display.imageHeight) return;
    }
    const values = getCircleCropValues(settings, sourceDimensions.width, sourceDimensions.height);
    event.preventDefault();
    circleGestureRef.current = {
      pointerId: event.pointerId,
      mode,
      startX: event.clientX,
      startY: event.clientY,
      startCenterX: values.centerX,
      startCenterY: values.centerY,
      startDiameter: values.diameter,
      centerClientX: display.centerClientX,
      centerClientY: display.centerClientY,
      startDistance: Math.max(1, Math.hypot(event.clientX - display.centerClientX, event.clientY - display.centerClientY)),
    };
    previewFrameRef.current?.setPointerCapture(event.pointerId);
  };

  const moveCircleGesture = (event: React.PointerEvent<HTMLDivElement>) => {
    const gesture = circleGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId || id !== "circle-crop") return;
    const display = getCircleCropDisplay();
    if (!display || !sourceDimensions) return;
    event.preventDefault();
    if (gesture.mode === "move") {
      const dx = (event.clientX - gesture.startX) / display.imageWidth * 100;
      const dy = (event.clientY - gesture.startY) / display.imageHeight * 100;
      const next = getCircleCropValues(
        { ...settings, centerX: gesture.startCenterX + dx, centerY: gesture.startCenterY + dy },
        sourceDimensions.width,
        sourceDimensions.height,
      );
      setSettings({ centerX: next.centerX, centerY: next.centerY });
      return;
    }
    const distance = Math.max(1, Math.hypot(event.clientX - gesture.centerClientX, event.clientY - gesture.centerClientY));
    const minimumDiameter = getMinimumCircleDiameterPercent(sourceDimensions.width, sourceDimensions.height);
    const diameter = Math.min(100, Math.max(minimumDiameter, gesture.startDiameter * distance / gesture.startDistance));
    const next = getCircleCropValues(
      { ...settings, diameter },
      sourceDimensions.width,
      sourceDimensions.height,
    );
    setSettings({ diameter: next.diameter, centerX: next.centerX, centerY: next.centerY });
  };

  const endCircleGesture = (event: React.PointerEvent<HTMLDivElement>) => {
    const gesture = circleGestureRef.current;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    circleGestureRef.current = null;
    const captureTarget = previewFrameRef.current;
    if (captureTarget?.hasPointerCapture(event.pointerId)) captureTarget.releasePointerCapture(event.pointerId);
  };

  const resizeCircleCropBy = (delta: number) => {
    if (!sourceDimensions) return;
    const values = getCircleCropValues(settings, sourceDimensions.width, sourceDimensions.height);
    const minimumDiameter = getMinimumCircleDiameterPercent(sourceDimensions.width, sourceDimensions.height);
    const next = getCircleCropValues(
      { ...settings, diameter: Math.min(100, Math.max(minimumDiameter, values.diameter + delta)) },
      sourceDimensions.width,
      sourceDimensions.height,
    );
    setSettings({ diameter: next.diameter, centerX: next.centerX, centerY: next.centerY });
  };

  const copyResult = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError(tx("Clipboard access was blocked. Select the text and copy it manually."));
    }
  };

  const trackResultDownload = (result: UtilityOutput, index: number) => {
    if (!context) return;
    const selectedCount = id === "combine-images" ? pairFiles.filter(Boolean).length : id === "photo-collage" ? collageSlots.filter(Boolean).length : files.length;
    captureAnalyticsEvent("download_clicked", {
      ...context,
      task_attempt_id: taskAttemptIdRef.current ?? undefined,
      export_id: exportIdRef.current ?? undefined,
      file_count: selectedCount,
      processing_mode: selectedCount > 1 ? "batch" : "client",
      output_format: analyticsFormat(result.mimeType),
      download_click_index: index + 1,
      result: "success",
    }, true);
  };

  const trackZipDownload = () => {
    if (!context || !zipExportIdRef.current) return;
    zipDownloadIndexRef.current += 1;
    captureAnalyticsEvent("download_clicked", {
      ...context,
      export_id: zipExportIdRef.current,
      file_count: results.length,
      processing_mode: "batch",
      output_format: "zip",
      download_click_index: zipDownloadIndexRef.current,
      result: "success",
    }, true);
  };

  const reorder = (index: number, direction: -1 | 1) => {
    const next = [...files];
    const other = index + direction;
    if (other < 0 || other >= next.length) return;
    [next[index], next[other]] = [next[other], next[index]];
    chooseFiles(next);
  };

  const actionClass = "inline-flex min-h-11 items-center justify-center rounded-lg px-5 py-3 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2";
  const secondaryActionClass = `${actionClass} border border-[var(--sit-line)] text-[var(--sit-ink)] hover:bg-[var(--sit-paper)]`;
  const primaryActionClass = `${actionClass} bg-[var(--sit-accent)] text-white hover:bg-[var(--sit-accent-hover)] disabled:cursor-not-allowed disabled:opacity-50`;
  const replaceLabel = id === "photo-collage" ? tx("Replace photos") : id === "combine-images" ? tx("Choose images") : isMultiple ? tx("Replace selection") : id === "og-image-generator" ? tx("Add background") : tx("Open another");
  const appendLabel = id === "gif-maker" ? tx("Add frames") : tx("Add pages");
  const hasAppendAction = id === "gif-maker" || id === "image-to-pdf";
  const uploadButtonLabel = id === "pdf-to-image" || id === "pdf-to-jpg" || id === "pdf-to-png" ? tx("Select PDF") : id === "video-to-gif" ? tx("Select video") : id === "compress-gif" ? tx("Select GIF") : id === "combine-images" ? tx("Select two images") : isMultiple ? tx("Select images") : tx("Select image");
  const uploadDropText = id === "pdf-to-image" || id === "pdf-to-jpg" || id === "pdf-to-png" ? tx("Drop a PDF here, or choose one from your device.") : id === "video-to-gif" ? tx("Drop a video here, or choose one from your device.") : id === "compress-gif" ? tx("Drop an animated GIF here, or choose one from your device.") : id === "combine-images" ? tx("Drop two images here, or choose them from your device.") : isMultiple ? tx("Drop images here, or choose them from your device.") : tx("Drop an image here, or choose one from your device.");
  const mobileReplaceLabel = id === "og-image-generator" ? tx("Background") : id === "photo-collage" || isMultiple ? tx("Replace") : id === "combine-images" ? tx("Choose") : tx("Open");
  const resultHeading = results.length > 1 ? tx("Results ready") : results[0]?.mimeType.startsWith("image/") ? tx("Image ready") : results[0]?.mimeType === "application/pdf" ? tx("PDF ready") : results[0]?.mimeType === "application/zip" ? tx("Files ready") : tx("Output ready");
  const collageTemplate = String(settings.template ?? "grid");
  const collageLayout = COLLAGE_TEMPLATES.find((template) => template.id === collageTemplate) ?? COLLAGE_TEMPLATES[0];
  const collageColumns = collageLayout.id === "row" ? collageCount : collageLayout.id === "column" ? 1 : collageLayout.id === "three-across" ? 3 : collageCount <= 4 ? 2 : 3;
  const collageRows = Math.ceil(collageCount / collageColumns);
  const rootClass = stage === "upload"
    ? "flex min-h-[480px] w-full flex-col bg-[var(--sit-surface)]"
    : "fixed inset-x-0 bottom-0 top-[64px] z-30 flex min-h-0 flex-col overflow-hidden bg-[var(--sit-surface)] sm:top-[72px]";
  const circleCropDisplay = id === "circle-crop" ? getCircleCropDisplay() : null;
  const circleCropValues = id === "circle-crop" && sourceDimensions
    ? getCircleCropValues(settings, sourceDimensions.width, sourceDimensions.height)
    : null;

  return <div className={rootClass} data-workflow-stage={stage} aria-labelledby={titleId}>
    {stage !== "upload" && <h2 id={titleId} data-upload-heading className="sr-only">{tx(task.uploadHeading ?? task.h1 ?? "")}</h2>}
    <input
      ref={inputRef}
      aria-label={tx(workspaceConfig.uploadLabel)}
      type="file"
      accept={workspaceConfig.acceptedFiles}
      multiple={isMultiple || id === "combine-images"}
      tabIndex={-1}
      className="sr-only"
      onChange={onFileInput}
    />

    {stage === "upload" && <div className="flex min-h-[480px] flex-1 flex-col">
      <UploadZone
        onFileSelect={(file, uploadMethod) => selectIncomingFiles([file], false, uploadMethod)}
        onFilesSelect={(incoming, uploadMethod) => selectIncomingFiles(incoming, false, uploadMethod)}
        onOpenFile={() => openFilePicker()}
        isLoading={busy}
        taskTitle={task.uploadHeading ? tx(task.uploadHeading) : tx("Select an image")}
        headingId={titleId}
        buttonLabel={uploadButtonLabel}
        dropText={uploadDropText}
        limitsText={tx(workspaceConfig.uploadHint)}
        detailText={tx("Your original files stay unchanged. Processing happens in this browser where supported.")}
        errorMessage={error}
      />
    </div>}

    {stage === "edit" && <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <TaskToolbar
        locale={locale}
        title={task.title}
        fileInputRef={inputRef}
        returnHref={`/${task.slug}`}
        openingDisabled={busy}
        backDisabled={false}
        openLabel={replaceLabel}
        mobileOpenLabel={mobileReplaceLabel}
        extraActions={hasAppendAction ? <button type="button" disabled={busy || files.length >= maxAllowed} onClick={() => openFilePicker("append")} className="border border-[var(--sit-line)] px-2.5 py-1.5 text-xs font-medium text-[var(--sit-muted)] transition-colors hover:bg-[var(--sit-wash)] hover:text-[var(--sit-ink)] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2">{appendLabel}</button> : undefined}
        onComplete={() => void process()}
        completeLabel={busy ? tx("Creating…") : tx("Create result")}
        completeDisabled={!ready || busy}
      />

      <div data-utility-layout className="flex min-h-0 flex-1 flex-col overflow-hidden md:flex-row">
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden p-3 sm:p-5">
          <div className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col">
            {files.length > 1 && <p className="mb-2 text-xs text-[var(--sit-muted)]">{tx(`${files.length} files selected`)}</p>}
            {id === "blur-face" && <p id="face-select-help" className="mb-2 text-sm leading-6 text-[var(--sit-muted)]">{tx("Drag on the photo to mark what to hide. Drag inside the blue box to move it; use the handle just outside its lower-right corner to resize.")}</p>}
            {id === "photo-collage" && <p className="mb-2 text-sm leading-6 text-[var(--sit-muted)]">{tx("Choose a layout and fill each photo slot. The preview updates as you work.")}</p>}
            {id === "watermark-image" && <p className="mb-2 text-sm leading-6 text-[var(--sit-muted)]">{tx("Enter text or choose a logo. The watermark appears directly on the photo preview.")}</p>}
            <div
              ref={previewFrameRef}
              data-utility-preview
              className={`relative flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-lg border border-[var(--sit-line)] bg-white p-3 ${id === "blur-face" || id === "circle-crop" ? "touch-none" : ""}`}
              onPointerDown={(event) => {
                if (id === "circle-crop") {
                  beginCircleGesture(event, "move");
                  return;
                }
                const target = event.target as HTMLElement;
                const mode = target.closest("[data-face-selection]") ? "move" : "draw";
                beginFaceGesture(event, mode);
              }}
              onPointerMove={(event) => {
                if (id === "circle-crop") {
                  moveCircleGesture(event);
                  return;
                }
                moveFaceGesture(event);
              }}
              onPointerUp={(event) => {
                if (id === "circle-crop") {
                  endCircleGesture(event);
                  return;
                }
                endFaceGesture(event);
              }}
              onPointerCancel={() => { pointerGestureRef.current = null; circleGestureRef.current = null; }}
              onLostPointerCapture={() => { pointerGestureRef.current = null; circleGestureRef.current = null; }}
            >
              {id === "photo-collage" ? <div className="grid h-full min-h-0 w-full max-w-5xl gap-2 p-2 sm:gap-3" style={{ gridTemplateColumns: `repeat(${collageColumns}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${collageRows}, minmax(0, 1fr))`, backgroundColor: collagePreviewTransparent ? "transparent" : String(settings.background ?? "#ffffff") }}>
                {collageSlots.slice(0, collageCount).map((file, index) => <div key={`preview-slot-${index}`} className="relative flex min-h-0 min-w-0 items-center justify-center overflow-hidden rounded-sm" style={{ backgroundColor: collagePreviewTransparent ? "transparent" : String(settings.background ?? "#ffffff") }}>
                  {file && collageSlotUrls[index] ? <img src={collageSlotUrls[index]!} alt={tx(`Photo ${index + 1} in collage`)} onLoad={() => markImageLoaded(file)} className="h-full w-full" style={{ objectFit: settings.fit === "fit" ? "contain" : "cover" }} /> : <span className="text-xs font-semibold text-[var(--sit-muted)]">{tx(`Photo ${index + 1}`)}</span>}
                </div>)}
              </div> : id === "combine-images" ? <div className={`grid h-full min-h-0 w-full max-w-5xl gap-2 sm:gap-3 ${settings.layout === "stacked" ? "grid-cols-1 grid-rows-2" : "grid-cols-2 grid-rows-1"}`}>
                {pairFiles.map((file, index) => <div key={`pair-preview-${index}`} className="flex min-h-0 min-w-0 items-center justify-center overflow-hidden rounded-sm bg-[var(--sit-paper)]">
                  {file && pairSlotUrls[index] ? <img src={pairSlotUrls[index]!} alt={tx(`Image ${index + 1} in combined result`)} onLoad={() => markImageLoaded(file)} className="max-h-full max-w-full object-contain" /> : <span className="text-xs font-semibold text-[var(--sit-muted)]">{tx(`Choose image ${index + 1}`)}</span>}
                </div>)}
              </div> : id === "og-image-generator" && !previewFile ? <div className="flex aspect-[1200/630] max-h-full w-full max-w-5xl items-center justify-center overflow-hidden rounded-lg px-8 py-6 text-center text-white sm:px-16" style={{ backgroundColor: String(settings.background ?? "#253746") }}>
                <div className="max-w-3xl"><p className="text-2xl font-bold leading-tight sm:text-5xl">{String(settings.title ?? tx("A clear title for your page"))}</p>{String(settings.subtitle ?? "") && <p className="mt-4 text-sm leading-6 text-white/85 sm:text-xl">{String(settings.subtitle)}</p>}</div>
              </div> : id === "og-image-generator" && previewUrl ? <div className="relative flex aspect-[1200/630] max-h-full w-full max-w-5xl items-center justify-center overflow-hidden rounded-lg px-8 py-6 text-center text-white sm:px-16">
                <img src={previewUrl} alt={tx("Open Graph background image preview")} onLoad={() => markImageLoaded(previewFile)} className="absolute inset-0 h-full w-full object-cover" />
                <div className="absolute inset-0 bg-black/35" />
                <div className="relative max-w-3xl"><p className="text-2xl font-bold leading-tight sm:text-5xl">{String(settings.title ?? tx("A clear title for your page"))}</p>{String(settings.subtitle ?? "") && <p className="mt-4 text-sm leading-6 text-white/85 sm:text-xl">{String(settings.subtitle)}</p>}</div>
              </div> : (id === "pdf-to-image" || id === "pdf-to-jpg" || id === "pdf-to-png") && files[0] ? <div className="max-w-sm text-center">
                <span aria-hidden="true" className="mx-auto flex h-16 w-16 items-center justify-center rounded-xl bg-[var(--sit-wash)] text-sm font-bold text-[var(--sit-accent)]">PDF</span>
                <p className="mt-4 break-all text-sm font-semibold text-[var(--sit-ink)]">{files[0].name}</p>
                <p className="mt-1 text-xs text-[var(--sit-muted)]">{fileSize(files[0].size, locale)} · {tx("preview pages after conversion")}</p>
              </div> : id === "video-to-gif" && previewUrl ? <video src={previewUrl} controls className="max-h-full max-w-full rounded-lg bg-black" aria-label={tx("Selected video preview")} /> : id === "compress-gif" && previewUrl ? previewUnavailableFor !== previewFile ? <img src={previewUrl} alt={tx("Selected animated GIF preview")} onLoad={() => markImageLoaded(previewFile)} onError={() => previewFile && setPreviewUnavailableFor(previewFile)} className="max-h-full max-w-full rounded-lg object-contain" /> : <p className="max-w-md p-8 text-center text-sm text-[var(--sit-muted)]" role="status">{tx("This browser can’t preview this GIF, but you can still try to compress it.")}</p> : previewFile?.type.startsWith("image/") ? previewUrl && previewUnavailableFor !== previewFile ? <img ref={previewImageRef} onLoad={(event) => { const image = event.currentTarget; markImageLoaded(previewFile); setSourceDimensions({ width: image.naturalWidth, height: image.naturalHeight }); setPreviewBounds((current) => current ? { ...current } : current); }} onError={() => setPreviewUnavailableFor(previewFile)} src={previewUrl} alt={tx("Selected image preview")} className="h-full max-h-full max-w-full object-contain" /> : <p className="p-8 text-center text-sm text-[var(--sit-muted)]" role="status">{previewUrl ? tx("This browser can’t preview this image. You can still try creating the result.") : tx("Preparing your image preview…")}</p> : <p className="max-w-md p-8 text-center text-sm text-[var(--sit-muted)]">{tx("Preview will be available after processing.")}</p>}

              {id === "watermark-image" && previewBounds && (String(settings.text ?? "").trim() || watermarkLogo) && <canvas
                ref={watermarkPreviewCanvasRef}
                data-watermark-image-preview
                role="img"
                aria-label={watermarkLogo ? tx("Logo watermark preview on the selected image") : tx("Text watermark preview on the selected image")}
                className="pointer-events-none absolute"
                style={{ left: previewBounds.left, top: previewBounds.top, width: previewBounds.width, height: previewBounds.height }}
              />}

              {id === "blur-face" && previewBounds && (() => {
                const x = Number(settings.x ?? 25), y = Number(settings.y ?? 20), width = Number(settings.width ?? 30), height = Number(settings.height ?? 35);
                return <div data-face-selection data-selection-x={x} data-selection-y={y} data-selection-width={Math.min(width, 100 - x)} data-selection-height={Math.min(height, 100 - y)} role="group" tabIndex={0} aria-label={tx("Selected area to blur or pixelate")} aria-describedby="face-select-help" onKeyDown={(event) => {
                  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
                  event.preventDefault(); const step = event.shiftKey ? 5 : 1;
                  setFaceRectangle(x + (event.key === "ArrowRight" ? step : event.key === "ArrowLeft" ? -step : 0), y + (event.key === "ArrowDown" ? step : event.key === "ArrowUp" ? -step : 0), width, height);
                }} className="absolute cursor-move border-2 border-[#4264d8] bg-[#4264d8]/10 outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#4264d8]" style={{ left: previewBounds.left + previewBounds.width * x / 100, top: previewBounds.top + previewBounds.height * y / 100, width: previewBounds.width * Math.min(width, 100 - x) / 100, height: previewBounds.height * Math.min(height, 100 - y) / 100 }}>
                  <canvas ref={faceEffectCanvasRef} data-face-effect-preview aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />
                  <span aria-hidden="true" className="absolute left-1 top-1 rounded bg-[#4264d8] px-1.5 py-0.5 text-[10px] font-semibold text-white"><span className="hidden sm:inline">{tx("Hide this area")}</span><span className="sm:hidden">{tx("Hide")}</span></span>
                  <button type="button" data-face-resize aria-label={tx("Resize selected area")} onPointerDown={(event) => {
                    event.stopPropagation();
                    beginFaceGesture(event, "resize");
                  }} onKeyDown={(event) => {
                    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
                    event.preventDefault(); event.stopPropagation(); const step = event.shiftKey ? 5 : 1;
                    setFaceRectangle(x, y, width + (event.key === "ArrowRight" ? step : event.key === "ArrowLeft" ? -step : 0), height + (event.key === "ArrowDown" ? step : event.key === "ArrowUp" ? -step : 0));
                  }} style={{ right: -52, bottom: -52 }} className="absolute z-10 inline-flex h-11 w-11 cursor-nwse-resize items-center justify-center rounded-full bg-white/90 p-1 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]"><span aria-hidden="true" className="h-4 w-4 rounded-full border-2 border-white bg-[#4264d8] shadow" /></button>
                </div>;
              })()}
              {id === "circle-crop" && circleCropDisplay && circleCropValues && (() => {
                const { left, top, imageWidth, imageHeight, side, centerX, centerY, leftEdge, topEdge, outputSize } = circleCropDisplay;
                // Leave the center draggable even when a small crop is narrower than the handle.
                const handleOffset = side / 2 + Math.max(32, side * 0.3);
                return <>
                  <div aria-hidden="true" className="pointer-events-none absolute" style={{ left, top, width: imageWidth, height: imageHeight, backgroundImage: `radial-gradient(circle at ${centerX - left}px ${centerY - top}px, transparent ${side / 2}px, rgb(15 23 42 / 55%) ${side / 2 + 1}px)` }} />
                  <canvas
                    ref={circleCropPreviewRef}
                    data-circle-crop-preview
                    data-circle-center-x={circleCropValues.centerX.toFixed(2)}
                    data-circle-center-y={circleCropValues.centerY.toFixed(2)}
                    data-circle-diameter={circleCropValues.diameter.toFixed(2)}
                    data-circle-zoom={circleCropValues.zoom.toFixed(2)}
                    data-circle-output-size={outputSize}
                    role="img"
                    aria-label={tx(`Circular crop preview, ${outputSize} by ${outputSize} pixels`)}
                    aria-describedby="circle-crop-help"
                    className="pointer-events-none absolute z-10 rounded-full"
                    style={{ left: leftEdge, top: topEdge, width: side, height: side }}
                  />
                  <div aria-hidden="true" className="pointer-events-none absolute z-20 rounded-full border-2 border-[#4264d8]" style={{ left: leftEdge, top: topEdge, width: side, height: side }} />
                  <button
                    type="button"
                    data-circle-resize
                    aria-label={tx("Resize circular crop")}
                    aria-describedby="circle-crop-help"
                    onPointerDown={(event) => {
                      event.stopPropagation();
                      beginCircleGesture(event, "resize");
                    }}
                    onKeyDown={(event) => {
                      if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) return;
                      event.preventDefault();
                      event.stopPropagation();
                      const step = event.shiftKey ? 5 : 1;
                      resizeCircleCropBy(event.key === "ArrowRight" || event.key === "ArrowDown" ? step : -step);
                    }}
                    className="absolute z-30 inline-flex h-11 w-11 cursor-nwse-resize items-center justify-center rounded-full bg-white/90 p-2 shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]"
                    style={{ left: leftEdge + handleOffset - 22, top: topEdge + handleOffset - 22 }}
                  >
                    <span aria-hidden="true" className="h-4 w-4 rounded-full border-2 border-white bg-[#4264d8] shadow" />
                  </button>
                </>;
              })()}
            </div>
            {id === "watermark-image" && watermarkPreviewError && <p className="mt-3 text-xs leading-5 text-[#7a5b0b]" role="status">{watermarkPreviewError}</p>}
            {(id === "pdf-to-image" || id === "pdf-to-jpg" || id === "pdf-to-png") && <p className="mt-3 text-xs leading-5 text-[var(--sit-muted)]">{tx("The pages and image previews appear here after conversion. The original PDF stays unchanged.")}</p>}
          </div>
        </div>

        <aside className="flex h-auto max-h-[min(34dvh,260px)] min-h-0 w-full shrink-0 flex-col border-t border-[var(--sit-line)] bg-[#fafaf8] md:h-full md:max-h-none md:w-[300px] md:border-l md:border-t-0" aria-label={tx(`${task.title} controls`)}>
          <div className="min-h-0 flex-1 overflow-auto p-4 sm:p-5">
            {id === "circle-crop" && <p id="circle-crop-help" className="mb-2 text-sm leading-6 text-[var(--sit-muted)]">{tx("Drag the circle to reposition it, or drag its handle to resize. The circle shows exactly what will remain; the shaded corners are cropped away.")}</p>}
          {id === "og-image-generator" && <p data-upload-limits className="mt-2 text-xs leading-5 text-[var(--sit-muted)]">{tx(workspaceConfig.uploadHint)}</p>}
          {id === "photo-collage" && <div className="mt-4 space-y-4">
            <fieldset><legend className="mb-2 text-xs font-semibold text-[var(--sit-muted)]">{tx("Layout")}</legend><div className="grid grid-cols-2 gap-2">{COLLAGE_TEMPLATES.map((template) => {
              const columns = template.id === "row" ? collageCount : template.id === "column" ? 1 : template.id === "three-across" ? 3 : collageCount <= 4 ? 2 : 3;
              const rows = Math.ceil(collageCount / columns);
              return <button key={template.id} type="button" aria-pressed={collageTemplate === template.id} onClick={() => setSettings({ template: template.id })} className={`flex min-h-20 items-center gap-2 rounded-lg border px-2 py-2 text-left text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] ${collageTemplate === template.id ? "border-[var(--sit-accent)] bg-[var(--sit-wash)]" : "border-[var(--sit-line)] bg-white hover:bg-[var(--sit-paper)]"}`}>
                <span aria-hidden="true" data-collage-template-preview={template.id} className="grid h-12 w-12 shrink-0 gap-0.5" style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))` }}>{Array.from({ length: collageCount }, (_, cell) => <span key={cell} className="min-h-0 min-w-0 rounded-[2px] bg-[#c9d4ce]" />)}</span>
                <span>{tx(template.label)}</span>
              </button>;
            })}</div></fieldset>
            <div><p className="mb-2 text-xs font-semibold text-[var(--sit-muted)]">{tx("Number of photos")}</p><div className="flex items-center gap-2"><button type="button" aria-label={tx("Remove one photo from collage")} disabled={collageCount <= 2} onClick={() => changeCollageCount(collageCount - 1)} className="min-h-11 min-w-11 rounded-lg border border-[var(--sit-line)] bg-white text-lg disabled:opacity-40">−</button><span aria-live="polite" className="min-w-20 text-center text-sm font-semibold">{tx(`${collageCount} photos`)}</span><button type="button" aria-label={tx("Add one photo to collage")} disabled={collageCount >= 9} onClick={() => changeCollageCount(collageCount + 1)} className="min-h-11 min-w-11 rounded-lg border border-[var(--sit-line)] bg-white text-lg disabled:opacity-40">+</button></div></div>
            <section aria-label={tx("Collage photo slots")}><p className="mb-2 text-xs font-semibold text-[var(--sit-muted)]">{tx("Photos")}</p><div className="grid grid-cols-2 gap-2">{collageSlots.slice(0, collageCount).map((file, index) => <label key={`collage-slot-${index}`} className="flex min-h-20 cursor-pointer flex-col justify-center rounded-lg border border-[var(--sit-line)] bg-white p-2 focus-within:ring-2 focus-within:ring-[#4264d8]"><span className="truncate text-[11px] font-semibold text-[var(--sit-ink)]">{tx(`Photo ${index + 1}`)}</span><span className="mt-1 truncate text-[10px] text-[var(--sit-muted)]">{file?.name ?? tx("Choose photo")}</span><input className="sr-only" type="file" accept={workspaceConfig.acceptedFiles} aria-label={tx(`${file ? "Replace" : "Choose"} photo ${index + 1}`)} onChange={(event) => { const chosen = event.currentTarget.files?.[0]; event.currentTarget.value = ""; if (chosen) chooseCollageSlot(index, chosen); }} /></label>)}</div></section>
          </div>}
          {id === "combine-images" && ready && <button
            type="button"
            disabled={busy}
            className="mt-3 min-h-11 w-full rounded-lg border border-[var(--sit-line)] bg-white px-3 text-sm font-semibold"
            onClick={() => {
              const [first, second] = pairFiles;
              if (!first || !second) return;
              setPairFiles([second, first]);
              chooseFiles([second, first], { stage: "edit" });
              setNotice(locale === "fr" ? "Ordre des images inversé." : "Image order reversed.");
            }}
          >{locale === "fr" ? "Inverser l’ordre des images" : "Swap images"}</button>}
          {id === "combine-images" && <section className="mt-4 grid grid-cols-2 gap-2" aria-label={tx("Images to combine")}>{pairFiles.map((file, index) => <label key={`pair-slot-${index}`} className="flex min-h-24 cursor-pointer flex-col justify-center rounded-lg border border-[var(--sit-line)] bg-white p-2 focus-within:ring-2 focus-within:ring-[#4264d8]"><span className="text-xs font-semibold">{tx(`Image ${index + 1}`)}</span><span className="mt-1 truncate text-[10px] text-[var(--sit-muted)]">{file?.name ?? tx("Choose image")}</span><input className="sr-only" type="file" accept={workspaceConfig.acceptedFiles} aria-label={tx(`Choose image ${index + 1}`)} onChange={(event) => { const chosen = event.currentTarget.files?.[0]; event.currentTarget.value = ""; if (!chosen) return; const next = [...pairFiles]; next[index] = chosen; setPairFiles(next); chooseFiles(next.filter((item): item is File => item !== null), { stage: "edit" }); trackFileSelection([chosen], "file_picker"); }} /></label>)}</section>}
          {((id === "gif-maker" || id === "image-to-pdf") && <section className="mt-4" aria-label={id === "gif-maker" ? tx("GIF frames") : tx("PDF pages")}>
            <h3 className="mb-2 text-xs font-semibold text-[var(--sit-muted)]">{id === "gif-maker" ? tx("Frame order") : tx("Page order")}</h3>
            <ul className="space-y-2">{files.map((file, index) => <li key={`${file.name}-${file.size}-${index}`} className="flex min-h-10 items-center gap-1 rounded-lg border border-[var(--sit-line)] bg-white p-1.5"><span className="min-w-0 flex-1 truncate text-[10px] text-[var(--sit-ink)]">{index + 1}. {file.name}</span><button type="button" disabled={index === 0} aria-label={tx(`Move ${file.name} up`)} onClick={() => reorder(index, -1)} className="min-h-8 min-w-8 rounded border border-[var(--sit-line)] text-xs disabled:opacity-40">↑</button><button type="button" disabled={index === files.length - 1} aria-label={tx(`Move ${file.name} down`)} onClick={() => reorder(index, 1)} className="min-h-8 min-w-8 rounded border border-[var(--sit-line)] text-xs disabled:opacity-40">↓</button><button type="button" aria-label={tx(`Remove ${file.name}`)} onClick={() => chooseFiles(files.filter((_, fileIndex) => fileIndex !== index), { stage: "edit" })} className="min-h-8 min-w-8 rounded border border-[var(--sit-line)] text-xs">×</button></li>)}</ul>
            {(files.length < minRequired) && <p className="mt-2 text-xs leading-5 text-[var(--sit-muted)]">{tx(`Add at least ${minRequired} ${id === "gif-maker" ? "images for the animation" : "image page"} to continue.`)}</p>}
          </section>)}
          <div className="mt-5"><UtilitySettingsPanel locale={locale} id={id} settings={settings} setSettings={setSettings} asset={watermarkLogo} setAsset={setWatermarkLogo} sourceFormats={collageSourceFormats} sourceCount={files.length} sourceWidth={sourceDimensions?.width} sourceHeight={sourceDimensions?.height} /></div>
          {files.length < minRequired && id !== "gif-maker" && id !== "photo-collage" && id !== "combine-images" && <p className="mt-3 text-xs leading-5 text-[var(--sit-muted)]">{tx(`Select at least ${minRequired} ${minRequired === 1 ? "file" : "files"} to create a result.`)}</p>}
          {id === "photo-collage" && !ready && <p className="mt-3 text-xs leading-5 text-[var(--sit-muted)]">{tx("Choose a photo for every slot to create the collage.")}</p>}
          {id === "combine-images" && !ready && <p className="mt-3 text-xs leading-5 text-[var(--sit-muted)]">{tx("Choose both images to continue.")}</p>}
          {id === "watermark-image" && files.length > 0 && !ready && <p className="mt-3 text-xs leading-5 text-[var(--sit-muted)]">{tx("Enter watermark text or choose a logo to create the image.")}</p>}
          {error && <p ref={id === "signature-resizer" ? focusSignatureError : undefined} tabIndex={id === "signature-resizer" ? -1 : undefined} className="mt-4 rounded border border-[#edc8c4] bg-[#fff7f5] p-3 text-sm leading-5 text-[#9b332b]" role="alert">{error}</p>}
          {busy && <div className="mt-4" role="status" aria-live="polite"><div className="flex items-center justify-between text-xs text-[var(--sit-muted)]"><span>{tx("Working in your browser…")}</span>{progress.total > 1 && <span>{progress.completed} / {progress.total}</span>}</div><div className="mt-2 h-1.5 overflow-hidden rounded bg-[#dfe2db]"><div className="h-full bg-[var(--sit-accent)] transition-[width]" style={{ width: `${progress.total ? Math.max(4, (progress.completed / progress.total) * 100) : 24}%` }} /></div><button type="button" onClick={() => activeControllerRef.current?.abort()} className={`mt-3 ${secondaryActionClass}`}>{tx("Cancel processing")}</button></div>}
          {notice && <p className="mt-4 rounded-lg border border-[#d8dfd5] bg-[#f5f8f3] p-3 text-sm leading-6 text-[var(--sit-ink)]" role="status">{notice}</p>}
          </div>
        </aside>
      </div>
    </div>}

    {stage === "result" && <div className="absolute inset-0 z-30 flex min-h-0 flex-col overflow-hidden bg-[var(--sit-surface)]">
      <header className="flex h-16 shrink-0 items-center justify-between border-b border-[var(--sit-line)] bg-white px-4 sm:px-6">
        <h1 className="mt-0.5 text-sm font-semibold text-[var(--sit-ink)]">{resultHeading}</h1>
        <button type="button" onClick={reset} className="border border-[var(--sit-line)] px-3 py-2 text-xs font-medium text-[var(--sit-muted)] transition-colors hover:bg-[var(--sit-wash)] hover:text-[var(--sit-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2">{tx("Choose another file")}</button>
      </header>
      <section className="flex min-h-0 flex-1 flex-col overflow-auto" aria-label={tx("Created results")}>
        {error && <p className="mx-auto mb-4 max-w-5xl rounded border border-[#edc8c4] bg-[#fff7f5] p-3 text-sm leading-5 text-[#9b332b]" role="alert">{error}</p>}
        {notice && <p className="mx-auto mb-4 max-w-5xl rounded-lg border border-[#d8dfd5] bg-[#f5f8f3] p-3 text-sm leading-6 text-[var(--sit-ink)]" role="status">{notice}</p>}
        {results.length === 1 && (() => {
          const result = results[0]!;
          const downloadLabel = result.mimeType.startsWith("image/") ? tx("Download image") : result.mimeType === "application/pdf" ? tx("Download PDF") : result.mimeType === "application/zip" ? tx("Download ZIP") : tx("Download file");
          return <section data-utility-result className="flex min-h-0 flex-1 flex-col items-center gap-3 overflow-auto bg-[var(--sit-surface)] px-4 py-3 md:gap-6 md:px-8 md:py-8" aria-label={tx("Created output")}>
            <div className="flex min-h-[120px] w-full max-w-[min(82vw,980px)] flex-1 items-center justify-center overflow-hidden" data-clarity-mask="true">
              {result.mimeType.startsWith("image/") && resultUrls[0] ? <img src={resultUrls[0]} alt={tx(`Preview of ${result.filename}`)} className="max-h-full max-w-full object-contain shadow-[0_18px_42px_rgba(28,31,27,0.18)]" /> : result.mimeType.startsWith("image/") ? <div className="h-48 w-72 animate-pulse bg-[#dedfd9]" aria-label={tx("Preparing preview")} /> : result.text ? <div className="w-full max-w-xl"><textarea readOnly aria-label={tx("Generated Base64 data URI")} value={result.text} className="h-40 w-full resize-y rounded border border-[var(--sit-control-line)] bg-white p-3 font-mono text-[10px] leading-4 text-[var(--sit-ink)]" /><button type="button" onClick={() => void copyResult(result.text!)} className="mt-2 min-h-10 w-full border border-[var(--sit-line)] bg-white text-xs font-semibold text-[var(--sit-ink)]">{copied ? tx("Copied") : tx("Copy data URI")}</button></div> : <div className="flex h-48 w-72 flex-col items-center justify-center gap-3 border border-[var(--sit-line)] bg-white text-[var(--sit-muted)]"><span className="flex h-16 w-16 items-center justify-center rounded-xl bg-[var(--sit-wash)] text-sm font-bold text-[var(--sit-accent)]">{result.mimeType === "application/pdf" ? "PDF" : result.mimeType === "application/zip" ? "ZIP" : tx("FILE")}</span><span className="max-w-[90%] truncate text-xs">{result.filename}</span></div>}
            </div>
            <div className="w-full max-w-[420px] space-y-2 text-center text-xs tabular-nums text-[var(--sit-muted)]">
              <p className="text-sm font-semibold text-[var(--sit-ink)]" title={result.filename}>{result.filename}</p>
              <p>{result.width && result.height ? `${result.width} × ${result.height}px · ` : ""}{(id === "resize-cm-mm" || id === "resize-pixels-kb") ? tx(`${result.blob.size.toLocaleString()} bytes`) : fileSize(result.blob.size, locale)} · {result.mimeType}</p>
            </div>
            <div className="mx-auto flex w-full max-w-[452px] shrink-0 flex-col gap-3 px-0 pb-1">
              {resultUrls[0] ? <a href={resultUrls[0]} download={result.filename} onClick={() => trackResultDownload(result, 0)} className="inline-flex items-center justify-center gap-2 bg-[var(--sit-accent)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--sit-accent-hover)] active:translate-y-px focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2">{downloadLabel}</a> : <button type="button" disabled className="bg-[var(--sit-accent)] px-5 py-3 text-sm font-semibold text-white opacity-50">{tx("Preparing download…")}</button>}
              {signatureArchive?.source === result.blob && (
                <a href={signatureArchive.url} download="signature.zip" className="text-sm underline underline-offset-4">
                  {locale === "fr" ? "Le WebP ne se télécharge pas ? Téléchargez le ZIP et extrayez la signature." : "WebP won’t save? Download the ZIP and extract the signature."}
                </a>
              )}
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-sm"><button type="button" onClick={() => setStage("edit")} className="font-medium text-[var(--sit-muted)] underline decoration-[#b9bcb5] underline-offset-4 hover:text-[var(--sit-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx("Edit again")}</button></div>
            </div>
          </section>;
        })()}
        {results.length > 1 && <div className="mx-auto grid w-full max-w-6xl gap-4 px-4 py-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-3">
          {results.map((result, index) => <article key={`${result.filename}-${index}`} className="min-w-0 rounded-xl border border-[var(--sit-line)] bg-white p-3 sm:p-4">
            {result.mimeType.startsWith("image/") && resultUrls[index] && <div className="mb-3 flex max-h-[min(62vh,680px)] min-h-40 items-center justify-center overflow-hidden rounded-lg bg-[var(--sit-paper)]"><img src={resultUrls[index]!} alt={tx(`Preview of ${result.filename}`)} className="max-h-[min(62vh,680px)] max-w-full object-contain" /></div>}
            {result.mimeType.startsWith("image/") && !resultUrls[index] && <div className="mb-3 flex h-48 items-center justify-center rounded-lg bg-[var(--sit-paper)] text-xs text-[var(--sit-muted)]" role="status">{tx("Preparing preview…")}</div>}
            {result.text && <div className="mb-3"><textarea readOnly aria-label={tx("Generated Base64 data URI")} value={result.text} className="h-40 w-full resize-y rounded border border-[var(--sit-control-line)] p-2 font-mono text-[10px] leading-4 text-[var(--sit-ink)]" /><button type="button" onClick={() => void copyResult(result.text!)} className="mt-2 min-h-10 w-full rounded border border-[var(--sit-line)] text-xs font-semibold text-[var(--sit-ink)]">{copied ? tx("Copied") : tx("Copy data URI")}</button></div>}
            <div className="flex flex-wrap items-baseline justify-between gap-2"><p className="min-w-0 truncate text-sm font-semibold text-[var(--sit-ink)]" title={result.filename}>{result.filename}</p><p className="text-xs text-[var(--sit-muted)]">{result.width && result.height ? `${result.width} × ${result.height} px · ` : ""}{fileSize(result.blob.size, locale)} · {result.mimeType}</p></div>
            {resultUrls[index] ? <a href={resultUrls[index]!} download={result.filename} onClick={() => trackResultDownload(result, index)} className={`mt-3 w-full ${primaryActionClass}`}>{tx("Download")}</a> : <button type="button" disabled className={`mt-3 w-full ${primaryActionClass}`}>{tx("Preparing download…")}</button>}
          </article>)}
        </div>}
        {results.length > 1 && <div className="mx-auto mt-4 flex max-w-6xl flex-wrap items-center gap-3">{zipUrl ? <a href={zipUrl} download={`${id}-results.zip`} onClick={trackZipDownload} className={primaryActionClass}>{tx("Download all as ZIP")}</a> : <button type="button" onClick={() => void makeZip()} disabled={zipBusy} className={`${primaryActionClass} disabled:opacity-60`}>{zipBusy ? tx("Preparing ZIP…") : tx("Download all as ZIP")}</button>}<span className="text-xs text-[var(--sit-muted)]">{tx("Only successful outputs are included.")}</span></div>}
        {results.length > 1 && <div className="mx-auto mt-4 pb-4"><button type="button" onClick={() => setStage("edit")} className="text-sm font-medium text-[var(--sit-muted)] underline decoration-[#b9bcb5] underline-offset-4 hover:text-[var(--sit-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#4264d8]">{tx("Edit again")}</button></div>}
        {results.length === 0 && <p className="mx-auto max-w-xl py-16 text-center text-sm text-[var(--sit-muted)]">{tx("No output was created. Choose another file or adjust the settings and try again.")}</p>}
      </section>
    </div>}
  </div>;
}
