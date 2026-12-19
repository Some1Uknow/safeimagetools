"use client";

import { localizeHref } from "@/lib/i18n/routes";
import { preservedOutputFormat } from "@/lib/output-format";
import { detectSourceImageFormat } from "@/lib/image-signature";

import React, { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { DEFAULT_ADJUSTMENTS } from "@/lib/types";
import type {
  Tool,
  Adjustments,
  Transform,
  CropRect,
  DrawingPath,
  TextOverlay,
  ShapeOverlay,
  DrawingSettings,
  TextSettings,
  ShapeSettings,
  ExportSettings,
  CompressionSettings,
  ResizeSettings,
  AspectRatio,
  HistoryState,
} from "@/lib/types";
import { FILTER_PRESETS } from "@/lib/filters";
import { Canvas } from "./Canvas";
import { Toolbar } from "./Toolbar";
import { AdjustmentsPanel } from "./AdjustmentsPanel";
import { FiltersPanel } from "./FiltersPanel";
import { DrawingPanel } from "./DrawingPanel";
import { TextPanel } from "./TextPanel";
import { ShapesPanel } from "./ShapesPanel";
import { CropPanel } from "./CropPanel";
import { ExportPanel } from "./ExportPanel";
import { downloadExportResult, exportImage, type ExportResult } from "@/lib/export";
import {
  compressionLimitBytes,
  compressImageToTarget,
  CompressionError,
  getDefaultCompressionFormat,
  getInitialCompressionTargetKb,
  MIN_COMPRESSION_TARGET_KB,
  type CompressionResult,
} from "@/lib/compress";
import {
  getDefaultResizeFormat,
  resizeImage,
  ResizeError,
  type ResizeResult,
} from "@/lib/resize";
import { editorText } from "@/lib/i18n/french-editor";
import { localePath } from "@/lib/i18n/locales";
import { UploadZone } from "./UploadZone";
import { TaskToolbar } from "./TaskToolbar";
import { ResultStage } from "./ResultStage";
import { ResizeCompression } from "./ResizeCompression";
import { CompressionPanel } from "./CompressionPanel";
import { ResizePanel } from "./ResizePanel";
import { getTaskInitialState } from "@/lib/tools";
import type { ToolDefinition } from "@/lib/tools";
import { createInitialCropRect } from "@/lib/crop";
import { renderCompositeToCanvas } from "@/lib/render";
import {
  captureAnalyticsEvent,
  createAnalyticsId,
  getEditorAnalyticsContext,
  type AnalyticsProperties,
  type EditorActionType,
} from "@/lib/analytics";

type WorkflowStage = "upload" | "edit" | "result";

function getSizeBucket(bytes: number) {
  if (bytes < 1024 * 1024) return "under_1mb";
  if (bytes < 5 * 1024 * 1024) return "1_to_5mb";
  if (bytes < 20 * 1024 * 1024) return "5_to_20mb";
  return "20mb_plus";
}

function getPixelBucket(width: number, height: number) {
  const megapixels = (width * height) / 1_000_000;
  if (megapixels < 1) return "under_1mp";
  if (megapixels < 5) return "1_to_5mp";
  if (megapixels < 12) return "5_to_12mp";
  return "12mp_plus";
}

function getOutputAnalyticsProperties(
  result: ExportResult | CompressionResult | ResizeResult,
) {
  return {
    output_bytes: result.blob.size,
    output_width: result.width,
    output_height: result.height,
    output_format: result.format,
    output_size_bucket: getSizeBucket(result.blob.size),
    output_pixel_bucket: getPixelBucket(result.width, result.height),
  };
}

function getCompressionErrorMessage(error: unknown) {
  if (!(error instanceof CompressionError)) {
    return "Your browser couldn't create the compressed image. Try WebP/JPEG or another image.";
  }

  switch (error.code) {
    case "invalid-target":
      return `Choose a target of at least ${MIN_COMPRESSION_TARGET_KB} KB.`;
    case "impossible-target":
      return "We couldn't reach this file size without making the image too small. Try a higher target.";
    case "unsupported-format":
      return "Your browser couldn't create that output format. Choose JPEG in More options.";
    case "invalid-image":
      return "This image doesn't have usable dimensions for compression. Try another image.";
    default:
      return "Your browser couldn't create the compressed image. Try WebP/JPEG or another image.";
  }
}

function getCompressionFailureCategory(error: unknown) {
  if (error instanceof CompressionError) {
    if (error.code === "invalid-target") return "invalid_target" as const;
    if (error.code === "impossible-target") return "impossible_target" as const;
    if (error.code === "unsupported-format") return "unsupported_format" as const;
    if (error.code === "invalid-image") return "invalid_image" as const;
    if (error.code === "encoding-failure") return "encoding_failure" as const;
  }
  return "canvas_error" as const;
}

function getResizeErrorMessage(error: unknown) {
  if (!(error instanceof ResizeError)) {
    return "Your browser couldn't create the resized image. Try another image or smaller dimensions.";
  }

  switch (error.code) {
    case "invalid-dimensions":
    case "file-size-limit":
      return error.message;
    case "unsupported-format":
      return "Your browser couldn't create that output format. Try PNG, JPEG, or WebP instead.";
    case "invalid-image":
      return "This image doesn't have usable dimensions for resizing. Try another image.";
    default:
      return "Your browser couldn't create the resized image. Try another image or smaller dimensions.";
  }
}

function getResizeFailureCategory(error: unknown) {
  if (error instanceof ResizeError) {
    if (error.code === "invalid-dimensions") return "invalid_dimensions" as const;
    if (error.code === "unsupported-format") return "unsupported_format" as const;
    if (error.code === "invalid-image") return "invalid_image" as const;
    if (error.code === "encoding-failure") return "encoding_failure" as const;
  }
  return "canvas_error" as const;
}

interface ImageEditorProps {
  locale?: string;
  task?: ToolDefinition;
  embedded?: boolean;
}

export function ImageEditor({ task, embedded = false, locale = "en" }: ImageEditorProps) {
  const relatedSquareTool = task?.slug === "square-image"
    ? { href: "/square-image-cropper", label: "Want to cut the image instead? Crop it to a square →" }
    : task?.slug === "square-image-cropper"
      ? { href: "/square-image", label: "Want to keep the whole photo? Make it square without cropping →" }
      : undefined;

  // Image state
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [originalImage, setOriginalImage] = useState<HTMLImageElement | null>(null);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [stage, setStage] = useState<WorkflowStage>("upload");
  const [compressResized, setCompressResized] = useState(false);
  const [result, setResult] = useState<ExportResult | CompressionResult | ResizeResult | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isLoading, setIsLoading] = useState(false);
  const editorOpenedTrackedRef = useRef(false);
  const taskAttemptIdRef = useRef<string | null>(null);
  const taskAttemptStartedAtRef = useRef<number | null>(null);
  const inputAnalyticsRef = useRef<{
    format: string;
    sizeBytes: number;
    pixelBucket?: string;
  } | null>(null);
  const exportAttemptCountRef = useRef(0);
  const usedActionsRef = useRef<Set<EditorActionType>>(new Set());
  const editActionCountRef = useRef(0);
  const latestExportRef = useRef<{
    taskAttemptId: string;
    exportId: string;
    completedAt: number;
    downloadClickCount: number;
    resultViewedTracked: boolean;
    properties: AnalyticsProperties;
  } | null>(null);
  const controlEventTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingControlChangeRef = useRef<{ emit: () => void } | null>(null);

  // Tool state
  const [activeTool, setActiveTool] = useState<Tool>("select");

  // View state
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const canvasContainerRef = useRef<HTMLDivElement>(null);

  // Adjustments state
  const [adjustments, setAdjustments] = useState<Adjustments>(DEFAULT_ADJUSTMENTS);
  const [activeFilter, setActiveFilter] = useState<string | null>(null);

  // Transform state
  const [transform, setTransform] = useState<Transform>({
    rotation: 0,
    flipX: false,
    flipY: false,
  });

  // Crop state
  const [cropRect, setCropRect] = useState<CropRect | null>(null);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>("free");

  // Drawing state
  const [drawingPaths, setDrawingPaths] = useState<DrawingPath[]>([]);
  const [drawingSettings, setDrawingSettings] = useState<DrawingSettings>({
    tool: "brush",
    color: "#ffffff",
    size: 8,
  });

  // Text state
  const [texts, setTexts] = useState<TextOverlay[]>([]);
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [textSettings, setTextSettings] = useState<TextSettings>({
    text: "",
    fontSize: 48,
    fontFamily: "Inter",
    color: "#ffffff",
    bold: false,
    italic: false,
    align: "left",
  });

  // Shape state
  const [shapes, setShapes] = useState<ShapeOverlay[]>([]);
  const [selectedShapeId, setSelectedShapeId] = useState<string | null>(null);
  const [shapeSettings, setShapeSettings] = useState<ShapeSettings>({
    type: "rectangle",
    fill: false,
    fillColor: "#3b82f6",
    strokeColor: "#ffffff",
    strokeWidth: 3,
  });

  // Export state
  const [exportSettings, setExportSettings] = useState<ExportSettings>({
    format: "png",
    quality: 90,
    scale: 1,
  });
  const [isExporting, setIsExporting] = useState(false);
  const [compressionSettings, setCompressionSettings] = useState<CompressionSettings>({
    targetKb: 100,
    format: "jpeg",
  });
  const [isCompressing, setIsCompressing] = useState(false);
  const [compressionError, setCompressionError] = useState<string | null>(null);
  const [resizeSettings, setResizeSettings] = useState<ResizeSettings>({
    width: 1,
    height: 1,
    lockAspectRatio: true,
    format: "png",
    mode: "fit",
    background: "white",
  });
  const [isResizing, setIsResizing] = useState(false);
  const [resizeError, setResizeError] = useState<string | null>(null);
  const autoFitZoomRef = useRef(true);

  // History state
  const [history, setHistory] = useState<HistoryState[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const isRestoringRef = useRef(false);
  const historyIndexRef = useRef(-1);

  // Keep historyIndex ref in sync
  useEffect(() => {
    historyIndexRef.current = historyIndex;
  }, [historyIndex]);

  // Refs to track latest state values for history saving
  const stateRef = useRef({
    adjustments,
    transform,
    drawingPaths,
    texts,
    shapes,
    cropRect,
  });

  // Keep state ref in sync
  useEffect(() => {
    stateRef.current = {
      adjustments,
      transform,
      drawingPaths,
      texts,
      shapes,
      cropRect,
    };
  }, [adjustments, transform, drawingPaths, texts, shapes, cropRect]);

  // Save state to history - uses setTimeout to run after React batch completes
  const saveToHistory = useCallback(() => {
    // Skip if we're restoring from history (undo/redo)
    if (isRestoringRef.current) return;

    // Use setTimeout(0) to ensure React batch has completed
    setTimeout(() => {
      if (isRestoringRef.current) return;

      const current = stateRef.current;
      const currentIdx = historyIndexRef.current;

      // Deep clone to avoid reference issues
      const state: HistoryState = {
        adjustments: { ...current.adjustments },
        transform: { ...current.transform },
        drawingPaths: current.drawingPaths.map((p) => ({
          ...p,
          points: p.points.map((pt) => ({ ...pt })),
        })),
        texts: current.texts.map((t) => ({ ...t })),
        shapes: current.shapes.map((s) => ({ ...s })),
        cropRect: current.cropRect ? { ...current.cropRect } : null,
      };

      setHistory((prev) => {
        const newHistory = prev.slice(0, currentIdx + 1);
        return [...newHistory, state];
      });
      historyIndexRef.current = currentIdx + 1;
      setHistoryIndex(currentIdx + 1);
    }, 0);
  }, []);

  // Calculate optimal zoom to fit image in viewport
  const calculateFitZoom = useCallback((imgWidth: number, imgHeight: number) => {
    const containerWidth = canvasContainerRef.current?.clientWidth || window.innerWidth;
    const containerHeight = canvasContainerRef.current?.clientHeight || window.innerHeight;
    const availableWidth = Math.max(1, containerWidth - 48);
    const availableHeight = Math.max(1, containerHeight - (task?.kind === "editor" ? 96 : 144));
    const fitZoom = Math.min(availableWidth / imgWidth, availableHeight / imgHeight);
    const ratio = task?.focus?.lockedAspectRatio;
    const frame = ratio ? createInitialCropRect({ width: imgWidth, height: imgHeight, naturalWidth: imgWidth, naturalHeight: imgHeight }, ratio) : null;
    const cropZoom = frame ? Math.min(140 / Math.min(frame.width, frame.height), availableWidth / frame.width, availableHeight / frame.height) : fitZoom;
    return Math.min(5, Math.max(fitZoom, cropZoom, 0.1));
  }, [task]);

  useEffect(() => {
    if (!image || !canvasContainerRef.current) return;

    const container = canvasContainerRef.current;
    const updateFit = () => {
      if (!autoFitZoomRef.current) return;
      const nextZoom = calculateFitZoom(
        image.naturalWidth || image.width,
        image.naturalHeight || image.height,
      );
      setZoom(nextZoom);
    };

    updateFit();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(updateFit);
    observer.observe(container);
    return () => observer.disconnect();
  }, [calculateFitZoom, image, stage]);

  useEffect(() => {
    if (stage === "upload") return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [stage]);

  const toolContext = useMemo(
    () => ({
      ...getEditorAnalyticsContext(task),
      editor_mode: task ? ("tool_page" as const) : ("standalone" as const),
    }),
    [task],
  );

  const getTaskAttemptId = useCallback(() => {
    if (!taskAttemptIdRef.current) taskAttemptIdRef.current = createAnalyticsId();
    return taskAttemptIdRef.current;
  }, []);

  const recordEditorAction = useCallback(
    (actionType: EditorActionType, properties: Partial<AnalyticsProperties> = {}) => {
      usedActionsRef.current.add(actionType);
      editActionCountRef.current += 1;
      captureAnalyticsEvent("editor_action_applied", {
        ...toolContext,
        task_attempt_id: taskAttemptIdRef.current ?? undefined,
        editor_tool: activeTool,
        ...properties,
        action_type: actionType,
      });
    },
    [activeTool, toolContext],
  );

  const recordControlChange = useCallback(
    (controlKey: string, controlValue: number | string, actionType: EditorActionType) => {
      usedActionsRef.current.add(actionType);
      editActionCountRef.current += 1;
      captureAnalyticsEvent("control_changed", {
        ...toolContext,
        task_attempt_id: taskAttemptIdRef.current ?? undefined,
        editor_tool: activeTool,
        control_key: controlKey,
        control_value: controlValue,
        action_type: actionType,
      });
    },
    [activeTool, toolContext],
  );

  const recordFormatSelected = useCallback(
    (
      format: NonNullable<AnalyticsProperties["output_format"]>,
      scope: NonNullable<AnalyticsProperties["format_scope"]>,
    ) => {
      usedActionsRef.current.add("export_format_selected");
      editActionCountRef.current += 1;
      captureAnalyticsEvent("format_selected", {
        ...toolContext,
        task_attempt_id: taskAttemptIdRef.current ?? undefined,
        editor_tool: activeTool,
        output_format: format,
        format_scope: scope,
        action_type: "export_format_selected",
      });
    },
    [activeTool, toolContext],
  );

  // Undo and redo are recorded only when a history state actually changes.
  const handleUndo = useCallback(() => {
    if (historyIndex > 0) {
      isRestoringRef.current = true;
      const prevState = history[historyIndex - 1];
      setAdjustments(prevState.adjustments);
      setTransform(prevState.transform);
      setDrawingPaths(prevState.drawingPaths);
      setTexts(prevState.texts);
      setShapes(prevState.shapes);
      setCropRect(prevState.cropRect);
      historyIndexRef.current = historyIndex - 1;
      setHistoryIndex(historyIndex - 1);
      recordEditorAction("undo");
      setTimeout(() => {
        isRestoringRef.current = false;
      }, 0);
    }
  }, [history, historyIndex, recordEditorAction]);

  const handleRedo = useCallback(() => {
    if (historyIndex < history.length - 1) {
      isRestoringRef.current = true;
      const nextState = history[historyIndex + 1];
      setAdjustments(nextState.adjustments);
      setTransform(nextState.transform);
      setDrawingPaths(nextState.drawingPaths);
      setTexts(nextState.texts);
      setShapes(nextState.shapes);
      setCropRect(nextState.cropRect);
      historyIndexRef.current = historyIndex + 1;
      setHistoryIndex(historyIndex + 1);
      recordEditorAction("redo");
      setTimeout(() => {
        isRestoringRef.current = false;
      }, 0);
    }
  }, [history, historyIndex, recordEditorAction]);

  const beginExport = useCallback(
    (properties: Partial<AnalyticsProperties>) => {
      if (controlEventTimerRef.current) {
        clearTimeout(controlEventTimerRef.current);
        controlEventTimerRef.current = null;
        const pendingControlChange = pendingControlChangeRef.current;
        pendingControlChangeRef.current = null;
        pendingControlChange?.emit();
      }
      const taskAttemptId = getTaskAttemptId();
      const exportId = createAnalyticsId();
      const attemptNumber = exportAttemptCountRef.current + 1;
      exportAttemptCountRef.current = attemptNumber;
      const startedAt = performance.now();
      const inputAnalytics = inputAnalyticsRef.current;
      const analyticsProperties: AnalyticsProperties = {
        ...toolContext,
        ...properties,
        input_format: inputAnalytics?.format,
        input_size_bucket: inputAnalytics ? getSizeBucket(inputAnalytics.sizeBytes) : undefined,
        input_pixel_bucket: inputAnalytics?.pixelBucket,
        editor_tool: activeTool,
        task_attempt_id: taskAttemptId,
        export_id: exportId,
        attempt_number: attemptNumber,
        actions_used: Array.from(usedActionsRef.current),
        edit_action_count: editActionCountRef.current,
      };
      latestExportRef.current = null;
      captureAnalyticsEvent("export_started", analyticsProperties);
      return { analyticsProperties, startedAt, taskAttemptId, exportId };
    },
    [activeTool, getTaskAttemptId, recordControlChange, toolContext],
  );

  const completeExport = useCallback(
    (
      result: ExportResult | CompressionResult | ResizeResult,
      exportAttempt: ReturnType<typeof beginExport>,
      additionalProperties: Partial<AnalyticsProperties> = {},
    ) => {
      const completedAt = performance.now();
      const inputBytes = sourceFile?.size ?? inputAnalyticsRef.current?.sizeBytes;
      const reductionPercent = inputBytes
        ? Math.round(((inputBytes - result.blob.size) / inputBytes) * 100)
        : undefined;
      const completedProperties: AnalyticsProperties = {
        ...exportAttempt.analyticsProperties,
        ...getOutputAnalyticsProperties(result),
        ...additionalProperties,
        duration_ms: Math.round(completedAt - exportAttempt.startedAt),
        ...(reductionPercent === undefined ? {} : { reduction_percent: reductionPercent }),
        actions_used: Array.from(usedActionsRef.current),
        edit_action_count: editActionCountRef.current,
        result: "success",
      };
      latestExportRef.current = {
        taskAttemptId: exportAttempt.taskAttemptId,
        exportId: exportAttempt.exportId,
        completedAt,
        downloadClickCount: 0,
        resultViewedTracked: false,
        properties: completedProperties,
      };
      captureAnalyticsEvent("export_completed", completedProperties);
    },
    [beginExport, sourceFile],
  );

  useEffect(() => {
    const latestExport = latestExportRef.current;
    if (stage !== "result" || !result || !latestExport || latestExport.resultViewedTracked) return;
    latestExport.resultViewedTracked = true;
    captureAnalyticsEvent("result_viewed", latestExport.properties);
  }, [result, stage]);

  const failExport = useCallback(
    (
      exportAttempt: ReturnType<typeof beginExport>,
      failureCategory: AnalyticsProperties["failure_category"],
      additionalProperties: Partial<AnalyticsProperties> = {},
    ) => {
      captureAnalyticsEvent("export_failed", {
        ...exportAttempt.analyticsProperties,
        ...additionalProperties,
        duration_ms: Math.round(performance.now() - exportAttempt.startedAt),
        result: "failure",
        failure_category: failureCategory ?? "unknown",
        actions_used: Array.from(usedActionsRef.current),
        edit_action_count: editActionCountRef.current,
      });
    },
    [beginExport],
  );

  useEffect(() => {
    if (editorOpenedTrackedRef.current) return;
    editorOpenedTrackedRef.current = true;
    captureAnalyticsEvent("editor_opened", toolContext);
  }, [task, toolContext]);

  useEffect(() => {
    if (task) {
      captureAnalyticsEvent("tool_viewed", toolContext);
    }
  }, [task, toolContext]);

  // Load image helper
  const loadImageToEditor = useCallback((img: HTMLImageElement, file: File) => {
    setIsLoading(true);
    setUploadError(null);
    setExportError(null);
    setResult(null);
    setSourceFile(file);
    setExportSettings({ format: getDefaultResizeFormat(file), quality: 90, scale: 1 });
    setCompressionSettings({
      targetKb: getInitialCompressionTargetKb(
        file,
        task?.focus?.compressionTargetKb,
      ),
      format: getDefaultCompressionFormat(file),
    });
    setCompressionError(null);
    setIsCompressing(false);

    const sourceWidth = img.naturalWidth || img.width;
    const sourceHeight = img.naturalHeight || img.height;
    const inputPixelBucket = getPixelBucket(sourceWidth, sourceHeight);
    if (inputAnalyticsRef.current) {
      inputAnalyticsRef.current = { ...inputAnalyticsRef.current, pixelBucket: inputPixelBucket };
    }
    const lockedResizeDimensions = task?.focus?.resizeDimensions;
    const defaultResizeDimensions = task?.focus?.defaultResizeDimensions;
    const squareResizeSize = task?.focus?.squareOutput
      ? Math.min(sourceWidth, sourceHeight)
      : undefined;
    setResizeSettings({
      width: lockedResizeDimensions?.width ?? defaultResizeDimensions?.width ?? squareResizeSize ?? sourceWidth,
      height: lockedResizeDimensions?.height ?? defaultResizeDimensions?.height ?? squareResizeSize ?? sourceHeight,
      lockAspectRatio: !lockedResizeDimensions && !task?.focus?.squareOutput,
      format: preservedOutputFormat(file),
      mode:
        task?.focus?.lockedResizeMode ??
        task?.focus?.resizeMode ??
        task?.focus?.allowedResizeModes?.[0] ??
        "fit",
      background: task?.focus?.resizeBackground ?? "white",
    });
    setResizeError(null);
    setIsResizing(false);

    setStage("edit");
    autoFitZoomRef.current = true;
    const initialState = getTaskInitialState(task);
    const initialCropRect = createInitialCropRect(img, initialState.aspectRatio) ?? (initialState.activeTool === "crop" ? { x: sourceWidth * 0.08, y: sourceHeight * 0.08, width: sourceWidth * 0.84, height: sourceHeight * 0.84 } : null);
    const initialTransform = { rotation: 0, flipX: false, flipY: false };

    setImage(img);
    setOriginalImage(img);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setActiveTool(initialState.activeTool);
    setAspectRatio(initialState.aspectRatio);
    setAdjustments(initialState.adjustments);
    setActiveFilter(initialState.activeFilter);
    setTransform(initialTransform);
    setDrawingPaths([]);
    setTexts([]);
    setShapes([]);
    setCropRect(initialCropRect);

    const initialHistory: HistoryState = {
      adjustments: { ...initialState.adjustments },
      transform: initialTransform,
      drawingPaths: [],
      texts: [],
      shapes: [],
      cropRect: initialCropRect,
    };
    setHistory([initialHistory]);
    historyIndexRef.current = 0;
    setHistoryIndex(0);
    setIsLoading(false);

    const inputAnalytics = inputAnalyticsRef.current;
    const uploadStartedAt = taskAttemptStartedAtRef.current;
    captureAnalyticsEvent("image_loaded", {
      ...toolContext,
      task_attempt_id: getTaskAttemptId(),
      editor_tool: initialState.activeTool,
      input_format: inputAnalytics?.format ?? "unknown",
      input_size_bucket: inputAnalytics ? getSizeBucket(inputAnalytics.sizeBytes) : "unknown",
      input_pixel_bucket: inputPixelBucket,
      upload_duration_ms:
        uploadStartedAt === null
          ? undefined
          : Math.round(performance.now() - uploadStartedAt),
    });
    if (task) {
      captureAnalyticsEvent("task_state_applied", {
        ...toolContext,
        task_attempt_id: getTaskAttemptId(),
        editor_tool: initialState.activeTool,
      });
    }
  }, [getTaskAttemptId, task, toolContext]);

  const readFileIntoEditor = useCallback(
    async (file: File, uploadMethod: "file_picker" | "drag_drop") => {
      if (controlEventTimerRef.current) {
        clearTimeout(controlEventTimerRef.current);
        controlEventTimerRef.current = null;
      }
      pendingControlChangeRef.current = null;
      const taskAttemptId = createAnalyticsId();
      const uploadStartedAt = performance.now();
      taskAttemptIdRef.current = taskAttemptId;
      taskAttemptStartedAtRef.current = uploadStartedAt;
      exportAttemptCountRef.current = 0;
      usedActionsRef.current.clear();
      editActionCountRef.current = 0;
      latestExportRef.current = null;

      const inputProperties = {
        ...toolContext,
        task_attempt_id: taskAttemptId,
        upload_method: uploadMethod,
        input_format: "unknown",
        input_size_bucket: getSizeBucket(file.size),
      };

      setIsLoading(true);
      setUploadError(null);
      setExportError(null);
      let inputFormat: Awaited<ReturnType<typeof detectSourceImageFormat>>;
      try {
        inputFormat = await detectSourceImageFormat(file);
      } catch (failure) {
        setIsLoading(false);
        setUploadError(failure instanceof Error ? failure.message : "Choose a still JPG, PNG, or WebP image.");
        captureAnalyticsEvent("upload_failed", {
          ...inputProperties,
          stage: "file_selection",
          result: "failure",
          failure_category: "unsupported_format",
        });
        return;
      }

      const sourceFile = new File([file], file.name, { type: inputFormat === "jpeg" ? "image/jpeg" : `image/${inputFormat}`, lastModified: file.lastModified });
      inputAnalyticsRef.current = { format: inputFormat, sizeBytes: file.size };
      const validatedProperties = { ...inputProperties, input_format: inputFormat };
      captureAnalyticsEvent("upload_started", validatedProperties);
      captureAnalyticsEvent("file_uploaded", { ...validatedProperties, result: "success" });

      const reader = new FileReader();
      reader.onerror = () => {
        setIsLoading(false);
        setUploadError("The image could not be read. Choose another file and try again.");
        captureAnalyticsEvent("upload_failed", {
          ...validatedProperties,
          stage: "file_read",
          result: "failure",
          failure_category: "file_read_error",
          upload_duration_ms: Math.round(performance.now() - uploadStartedAt),
        });
      };
      reader.onload = (event) => {
        const img = new Image();
        img.onerror = () => {
          setIsLoading(false);
          setUploadError("This image could not be decoded by your browser.");
          captureAnalyticsEvent("upload_failed", {
            ...validatedProperties,
            stage: "image_decode",
            result: "failure",
            failure_category: "image_decode_error",
            upload_duration_ms: Math.round(performance.now() - uploadStartedAt),
          });
        };
        img.onload = () => loadImageToEditor(img, sourceFile);
        img.src = event.target?.result as string;
      };
      reader.readAsDataURL(sourceFile);
    },
    [loadImageToEditor, toolContext],
  );

  // Handle file upload
  const handleFileUpload = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) readFileIntoEditor(file, "file_picker");
      e.target.value = "";
    },
    [readFileIntoEditor],
  );

  // A file picker can finish before React attaches the change listener.
  // Normal change events already clear the input, so each file opens once.
  useEffect(() => {
    const input = fileInputRef.current;
    const pending = input?.files?.[0];
    if (!input || !pending) return;
    input.value = "";
    readFileIntoEditor(pending, "file_picker");
  }, [readFileIntoEditor]);

  // Handle file select from UploadZone
  const handleFileSelect = useCallback(
    (file: File, uploadMethod: "file_picker" | "drag_drop") =>
      readFileIntoEditor(file, uploadMethod),
    [readFileIntoEditor],
  );

  useEffect(() => {
    return () => {
      if (controlEventTimerRef.current) {
        clearTimeout(controlEventTimerRef.current);
        controlEventTimerRef.current = null;
      }
      pendingControlChangeRef.current = null;
    };
  }, []);

  const scheduleControlEvent = useCallback(
    (
      controlKey: string,
      controlValue: number | string,
      actionType: EditorActionType = "adjustment_changed",
    ) => {
      if (controlEventTimerRef.current) {
        clearTimeout(controlEventTimerRef.current);
      }
      const pendingControlChange = {
        emit: () => recordControlChange(controlKey, controlValue, actionType),
      };
      pendingControlChangeRef.current = pendingControlChange;

      controlEventTimerRef.current = setTimeout(() => {
        if (pendingControlChangeRef.current !== pendingControlChange) return;
        pendingControlChangeRef.current = null;
        controlEventTimerRef.current = null;
        pendingControlChange.emit();
      }, 400);
    },
    [recordControlChange],
  );

  // Handle adjustments change
  const handleAdjustmentsChange = useCallback(
    (newAdjustments: Partial<Adjustments>) => {
      setAdjustments((prev) => ({ ...prev, ...newAdjustments }));
      setActiveFilter(null);
      const [controlKey, controlValue] = Object.entries(newAdjustments)[0] ?? [];
      if (controlKey && typeof controlValue === "number") {
        scheduleControlEvent(controlKey, controlValue);
      }
    },
    [scheduleControlEvent],
  );

  // Handle filter apply
  const handleApplyFilter = useCallback(
    (filterId: string) => {
      const filter = FILTER_PRESETS.find((f) => f.id === filterId);
      if (filter) {
        setAdjustments({ ...DEFAULT_ADJUSTMENTS, ...filter.adjustments });
        setActiveFilter(filterId);
        recordEditorAction("filter_applied", {
          control_key: "filter",
          control_value: filterId,
        });
      }
    },
    [recordEditorAction],
  );

  const completeProcessing = useCallback(
    async (cropOverride: CropRect | null = cropRect) => {
      if (!image) return;

      setIsExporting(true);
      setExportError(null);
      const exportAttempt = beginExport({
        output_format: exportSettings.format,
        export_scale: exportSettings.scale,
        export_quality: exportSettings.quality,
        editor_tool: activeTool,
      });

      try {
        const nextResult = await exportImage({
          image,
          adjustments,
          transform,
          drawingPaths,
          texts,
          shapes,
          cropRect: cropOverride,
          settings: exportSettings,
        });
        setResult(nextResult);
        setStage("result");
        completeExport(nextResult, exportAttempt, {
          output_format: exportSettings.format,
          export_scale: exportSettings.scale,
          export_quality: exportSettings.quality,
        });
      } catch (error) {
        console.error("Export failed:", error);
        setExportError("The image could not be created. Try a smaller image or selection and try again.");
        failExport(exportAttempt, "canvas_error", { output_format: exportSettings.format });
      } finally {
        setIsExporting(false);
      }
    },
    [
      adjustments,
      cropRect,
      drawingPaths,
      exportSettings,
      beginExport,
      completeExport,
      failExport,
      image,
      shapes,
      texts,
      transform,
    ],
  );

  const handleToolChange = useCallback(
    (nextTool: Tool) => {
      const allowedTools = task?.focus?.allowedTools;
      if (allowedTools && !allowedTools.includes(nextTool)) return;
      if (nextTool !== activeTool) {
        captureAnalyticsEvent("editor_tool_selected", {
          ...toolContext,
          task_attempt_id: taskAttemptIdRef.current ?? undefined,
          previous_editor_tool: activeTool,
          editor_tool: nextTool,
        });
      }
      if (nextTool === "crop" && image && !cropRect) {
        const width = image.naturalWidth || image.width;
        const height = image.naturalHeight || image.height;
        setCropRect(createInitialCropRect(image, aspectRatio) ?? { x: width * 0.08, y: height * 0.08, width: width * 0.84, height: height * 0.84 });
      }
      setActiveTool(nextTool);
    },
    [activeTool, aspectRatio, cropRect, image, task, toolContext],
  );

  // Handle transform
  const handleRotate = useCallback((degrees: number) => {
    setTransform((prev) => ({
      ...prev,
      rotation: (prev.rotation + degrees) % 360,
    }));
    recordEditorAction(degrees < 0 ? "rotate_left" : "rotate_right", {
      rotation_degrees: degrees,
    });
    saveToHistory();
  }, [recordEditorAction, saveToHistory]);

  const handleFlipX = useCallback(() => {
    setTransform((prev) => ({ ...prev, flipX: !prev.flipX }));
    recordEditorAction("flip_horizontal");
    saveToHistory();
  }, [recordEditorAction, saveToHistory]);

  const handleFlipY = useCallback(() => {
    setTransform((prev) => ({ ...prev, flipY: !prev.flipY }));
    recordEditorAction("flip_vertical");
    saveToHistory();
  }, [recordEditorAction, saveToHistory]);

  // Handle crop
  const handleApplyCrop = useCallback(async () => {
    if (!image || !cropRect) return;

    if (task && task.kind !== "editor" && !task.focus?.continueAfterCrop) {
      recordEditorAction("crop_applied");
      await completeProcessing(cropRect);
      return;
    }

    const canvas = document.createElement("canvas");
    renderCompositeToCanvas(canvas, {
      image,
      adjustments,
      transform,
      drawingPaths,
      texts,
      shapes,
      cropRect,
    });

    const newImg = new Image();
    newImg.onload = () => {
      setImage(newImg);
      setOriginalImage(newImg);
      setCropRect(null);
      setAdjustments(DEFAULT_ADJUSTMENTS);
      setActiveFilter(null);
      setTransform({ rotation: 0, flipX: false, flipY: false });
      setDrawingPaths([]);
      setTexts([]);
      setShapes([]);
      setResizeSettings((previous) => {
        const nextWidth = newImg.naturalWidth || newImg.width;
        const nextHeight = newImg.naturalHeight || newImg.height;
        const squareSize = task?.focus?.squareOutput
          ? Math.min(nextWidth, nextHeight)
          : nextWidth;
        return {
          ...previous,
          width: task?.focus?.resizeDimensions?.width ?? task?.focus?.defaultResizeDimensions?.width ?? squareSize,
          height: task?.focus?.resizeDimensions?.height ?? task?.focus?.defaultResizeDimensions?.height ?? (task?.focus?.squareOutput ? squareSize : nextHeight),
          lockAspectRatio: false,
        };
      });
      setActiveTool(task?.focus?.continueAfterCrop ? "resize" : task?.operation === "crop" ? "crop" : "select");
      autoFitZoomRef.current = true;
      setStage("edit");
      setHistory([
        {
          adjustments: { ...DEFAULT_ADJUSTMENTS },
          transform: { rotation: 0, flipX: false, flipY: false },
          drawingPaths: [],
          texts: [],
          shapes: [],
          cropRect: null,
        },
      ]);
      historyIndexRef.current = 0;
      setHistoryIndex(0);
      recordEditorAction("crop_applied");
    };
    newImg.onerror = () => {
      setUploadError("The crop could not be applied. Try a smaller selection.");
    };
    newImg.src = canvas.toDataURL("image/png");
  }, [
    adjustments,
    completeProcessing,
    cropRect,
    drawingPaths,
    image,
    recordEditorAction,
    shapes,
    task,
    texts,
    transform,
  ]);

  const handleAspectRatioChange = useCallback((ratio: AspectRatio) => {
    if (ratio !== aspectRatio) {
      recordEditorAction("crop_aspect_ratio_selected", {
        control_key: "aspect_ratio",
        control_value: ratio,
      });
    }
    setAspectRatio(ratio);
    setExportError(null);
    if (!image) return;
    const width = image.naturalWidth || image.width;
    const height = image.naturalHeight || image.height;
    const frame = createInitialCropRect(image, ratio) ?? { x: width * 0.08, y: height * 0.08, width: width * 0.84, height: height * 0.84 };
    setCropRect(frame);
    const availableWidth = Math.max(1, (canvasContainerRef.current?.clientWidth ?? window.innerWidth) - 48);
    const availableHeight = Math.max(1, (canvasContainerRef.current?.clientHeight ?? window.innerHeight) - 96);
    const minFrameZoom = Math.min(140 / Math.min(frame.width, frame.height), availableWidth / frame.width, availableHeight / frame.height);
    autoFitZoomRef.current = false;
    setZoom(previous => Math.min(5, Math.max(previous, minFrameZoom)));
  }, [aspectRatio, image, recordEditorAction]);

  const handleGestureZoom = useCallback((nextZoom: number) => {
    autoFitZoomRef.current = false;
    setZoom(nextZoom);
  }, []);

  // Handle drawing
  const handleAddDrawingPath = useCallback(
    (path: DrawingPath) => {
      setDrawingPaths((prev) => [...prev, path]);
      recordEditorAction("drawing_added");
      saveToHistory();
    },
    [recordEditorAction, saveToHistory],
  );

  const handleClearDrawings = useCallback(() => {
    if (drawingPaths.length === 0) return;
    setDrawingPaths([]);
    recordEditorAction("drawings_cleared");
    saveToHistory();
  }, [drawingPaths.length, recordEditorAction, saveToHistory]);

  // Handle text
  const handleAddText = useCallback(
    (text: TextOverlay) => {
      setTexts((prev) => [...prev, text]);
      recordEditorAction("text_added");
      saveToHistory();
    },
    [recordEditorAction, saveToHistory],
  );

  const handleUpdateText = useCallback(
    (id: string, updates: Partial<TextOverlay>) => {
      setTexts((prev) =>
        prev.map((t) => (t.id === id ? { ...t, ...updates } : t)),
      );
    },
    [],
  );

  const handleRemoveText = useCallback(
    (id: string) => {
      if (!texts.some((text) => text.id === id)) return;
      setTexts((prev) => prev.filter((t) => t.id !== id));
      if (selectedTextId === id) setSelectedTextId(null);
      recordEditorAction("text_removed");
      saveToHistory();
    },
    [recordEditorAction, selectedTextId, saveToHistory, texts],
  );

  const handleAddNewText = useCallback(() => {
    const newText: TextOverlay = {
      id: `text-${Date.now()}`,
      text: textSettings.text || "New Text",
      x: image ? image.width / 2 : 200,
      y: image ? image.height / 2 : 200,
      fontSize: textSettings.fontSize,
      fontFamily: textSettings.fontFamily,
      color: textSettings.color,
      bold: textSettings.bold,
      italic: textSettings.italic,
      align: textSettings.align,
    };
    setTexts((prev) => [...prev, newText]);
    setSelectedTextId(newText.id);
    recordEditorAction("text_added");
    saveToHistory();
  }, [image, recordEditorAction, saveToHistory, textSettings]);

  // Handle shapes
  const handleAddShape = useCallback(
    (shape: ShapeOverlay) => {
      setShapes((prev) => [...prev, shape]);
      recordEditorAction("shape_added", { shape_type: shape.type });
      saveToHistory();
    },
    [recordEditorAction, saveToHistory],
  );

  const handleRemoveShape = useCallback(
    (id: string) => {
      const shape = shapes.find((item) => item.id === id);
      if (!shape) return;
      setShapes((prev) => prev.filter((s) => s.id !== id));
      if (selectedShapeId === id) setSelectedShapeId(null);
      recordEditorAction("shape_removed", { shape_type: shape.type });
      saveToHistory();
    },
    [recordEditorAction, selectedShapeId, saveToHistory, shapes],
  );

  const handleUpdateShape = useCallback(
    (id: string, updates: Partial<ShapeOverlay>) => {
      setShapes((prev) =>
        prev.map((s) => (s.id === id ? { ...s, ...updates } : s)),
      );
      // Note: Don't save to history here - it's called on every drag frame
      // History is saved via onDragEnd callback when drag completes
    },
    [],
  );

  const handleExportSettingsChange = useCallback(
    (nextSettings: Partial<ExportSettings>) => {
      setExportSettings((prev) => ({ ...prev, ...nextSettings, format: preservedOutputFormat(sourceFile) }));
      if (nextSettings.format) {
        recordFormatSelected(nextSettings.format, "export");
      }
      if (typeof nextSettings.scale === "number" && Number.isFinite(nextSettings.scale)) {
        scheduleControlEvent("export_scale", nextSettings.scale, "export_scale_changed");
      }
      if (typeof nextSettings.quality === "number" && Number.isFinite(nextSettings.quality)) {
        scheduleControlEvent("export_quality", nextSettings.quality, "export_quality_changed");
      }
    },
    [recordFormatSelected, scheduleControlEvent, sourceFile],
  );

  const handleCompressionSettingsChange = useCallback(
    (nextSettings: Partial<CompressionSettings>) => {
      const fixedTargetKb = task?.focus?.compressionTargetKb;
      setCompressionSettings((prev) => ({
        ...prev,
        ...nextSettings,
        ...(fixedTargetKb === undefined ? {} : { targetKb: fixedTargetKb }),
        format: preservedOutputFormat(sourceFile),
      }));
      setCompressionError(null);

      if (
        fixedTargetKb === undefined &&
        typeof nextSettings.targetKb === "number" &&
        Number.isFinite(nextSettings.targetKb)
      ) {
        scheduleControlEvent("target_kb", nextSettings.targetKb, "compression_target_changed");
      }
      if (nextSettings.format) {
        recordFormatSelected(nextSettings.format, "compression");
      }
    },
    [recordFormatSelected, scheduleControlEvent, sourceFile, task],
  );

  const handleResizeSettingsChange = useCallback(
    (nextSettings: Partial<ResizeSettings>) => {
      const lockedDimensions = task?.focus?.resizeDimensions;
      const lockedFormat = task?.slug === "resize-image" ? undefined : preservedOutputFormat(sourceFile);
      const lockedResizeMode = task?.focus?.lockedResizeMode;
      const allowedResizeModes = task?.focus?.allowedResizeModes;
      setResizeSettings((prev) => ({
        ...prev,
        ...nextSettings,
        ...(lockedDimensions
          ? {
              width: lockedDimensions.width,
              height: lockedDimensions.height,
              lockAspectRatio: false,
            }
          : {}),
        ...(lockedFormat ? { format: lockedFormat } : {}),
        ...(lockedResizeMode
          ? { mode: lockedResizeMode }
          : nextSettings.mode &&
              allowedResizeModes &&
              !allowedResizeModes.includes(nextSettings.mode)
            ? { mode: prev.mode }
            : {}),
      }));
      setResizeError(null);

      if (typeof nextSettings.width === "number" && Number.isFinite(nextSettings.width)) {
        scheduleControlEvent("resize_width", nextSettings.width, "resize_dimensions_changed");
      } else if (typeof nextSettings.height === "number" && Number.isFinite(nextSettings.height)) {
        scheduleControlEvent("resize_height", nextSettings.height, "resize_dimensions_changed");
      }
      if (nextSettings.mode) {
        recordControlChange("resize_mode", nextSettings.mode, "resize_mode_changed");
      }
      if (nextSettings.format) {
        recordFormatSelected(nextSettings.format, "resize");
      }
    },
    [recordControlChange, recordFormatSelected, scheduleControlEvent, sourceFile, task],
  );

  const handleCompress = useCallback(async () => {
    if (!image || !sourceFile) return;

    const { targetKb, format } = compressionSettings;
    if (!Number.isFinite(targetKb) || targetKb < MIN_COMPRESSION_TARGET_KB) {
      setCompressionError(`Choose a target of at least ${MIN_COMPRESSION_TARGET_KB} KB.`);
      captureAnalyticsEvent("validation_failed", {
        ...toolContext,
        task_attempt_id: getTaskAttemptId(),
        editor_tool: activeTool,
        stage: "settings",
        field: "target_kb",
        reason_code: "below_minimum_or_invalid",
        target_kb: Number.isFinite(targetKb) ? targetKb : undefined,
        result: "failure",
        failure_category: "invalid_target",
      });
      return;
    }

    const analyticsProperties = {
      output_format: format,
      compression_format: format,
      target_kb: targetKb,
    };
    const targetBytes = task?.focus?.compressionTargetBytes ?? compressionLimitBytes(targetKb, compressionSettings.strictLimit);
    setCompressionError(null);
    setIsCompressing(true);
    const exportAttempt = beginExport(analyticsProperties);

    try {
      const nextResult = await compressImageToTarget({
        image,
        sourceFile,
        targetBytes,
        format,
      });
      setResult(nextResult);
      setStage("result");
      completeExport(nextResult, exportAttempt, {
        ...analyticsProperties,
        target_met: nextResult.blob.size <= targetBytes,
      });
    } catch (error) {
      setCompressionError(getCompressionErrorMessage(error));
      failExport(exportAttempt, getCompressionFailureCategory(error), analyticsProperties);
    } finally {
      setIsCompressing(false);
    }
  }, [
    activeTool,
    beginExport,
    completeExport,
    compressionSettings,
    failExport,
    getTaskAttemptId,
    image,
    sourceFile,
    task,
    toolContext,
  ]);

  const handleResize = useCallback(async () => {
    if (!image || !sourceFile) return;

    const { width, height, format } = resizeSettings;
    const analyticsProperties = {
      output_format: format,
      resize_width: width,
      resize_height: height,
      resize_mode: resizeSettings.mode,
    };
    setResizeError(null);
    setIsResizing(true);
    const exportAttempt = beginExport(analyticsProperties);

    try {
      let resizeSource = image;
      let resizeFile = sourceFile;
      if (task?.kind === "editor") {
        const composite = await exportImage({image, adjustments, transform, drawingPaths, texts, shapes, cropRect, settings: {format: "png", quality: 100, scale: 1}});
        // Reusing a same-size transparent PNG avoids a second decode/encode pass,
        // which can round translucent pixels differently between browser engines.
        if (format === "png" && width === composite.width && height === composite.height && resizeSettings.background === "transparent") {
          const nextResult: ResizeResult = {
            ...composite,
            resize: { originalWidth: composite.width, originalHeight: composite.height, outputWidth: width, outputHeight: height },
          };
          setResult(nextResult);
          setStage("result");
          completeExport(nextResult, exportAttempt, analyticsProperties);
          return;
        }
        resizeFile = new File([composite.blob], "edited.png", {type: "image/png"});
        const url = URL.createObjectURL(composite.blob);
        try {
          resizeSource = await new Promise<HTMLImageElement>((resolve, reject) => {
            const nextImage = new Image(); nextImage.onload = () => resolve(nextImage); nextImage.onerror = () => reject(new Error("Could not prepare the edited image.")); nextImage.src = url;
          });
        } finally {URL.revokeObjectURL(url);}
      }
      const nextResult = await resizeImage({
        image: resizeSource,
        sourceFile: resizeFile,
        width,
        height,
        format,
        mode: resizeSettings.mode,
        background: resizeSettings.background,
        maximumBytes: format === "jpeg" ? resizeSettings.maximumBytes : undefined,
      });
      setResult(nextResult);
      setStage("result");
      completeExport(nextResult, exportAttempt, analyticsProperties);
    } catch (error) {
      setResizeError(getResizeErrorMessage(error));
      const failureCategory = getResizeFailureCategory(error);
      if (failureCategory === "invalid_dimensions") {
        captureAnalyticsEvent("validation_failed", {
          ...toolContext,
          task_attempt_id: exportAttempt.taskAttemptId,
          export_id: exportAttempt.exportId,
          editor_tool: activeTool,
          stage: "settings",
          field: "resize_dimensions",
          reason_code: "invalid_dimensions",
          ...analyticsProperties,
          result: "failure",
          failure_category: failureCategory,
        });
      }
      failExport(exportAttempt, failureCategory, analyticsProperties);
    } finally {
      setIsResizing(false);
    }
  }, [
    activeTool,
    beginExport,
    completeExport,
    failExport,
    image,
    resizeSettings,
    sourceFile,
    toolContext,
    task, adjustments, transform, drawingPaths, texts, shapes, cropRect,
  ]);

  const handleExport = useCallback(() => completeProcessing(cropRect), [completeProcessing, cropRect]);

  const handleEditAgain = useCallback(() => {
    recordEditorAction("edit_after_export");
    setStage("edit");
  }, [recordEditorAction]);

  const handleStartOver = useCallback(() => {
    if (taskAttemptIdRef.current) recordEditorAction("start_over");
    setImage(null);
    setOriginalImage(null);
    setSourceFile(null);
    setResult(null);
    setStage("upload");
    setIsLoading(false);
    setUploadError(null);
    setExportError(null);
    setCompressionSettings({ targetKb: 100, format: "jpeg" });
    setCompressionError(null);
    setIsCompressing(false);
    setResizeSettings({
      width: 1,
      height: 1,
      lockAspectRatio: true,
      format: "png",
      mode: "fit",
      background: "white",
    });
    setResizeError(null);
    setIsResizing(false);
    setActiveTool("select");
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setAdjustments(DEFAULT_ADJUSTMENTS);
    setActiveFilter(null);
    setTransform({ rotation: 0, flipX: false, flipY: false });
    setCropRect(null);
    setDrawingPaths([]);
    setTexts([]);
    setShapes([]);
    setHistory([]);
    setHistoryIndex(-1);
    historyIndexRef.current = -1;
    autoFitZoomRef.current = true;
    taskAttemptIdRef.current = null;
    taskAttemptStartedAtRef.current = null;
    inputAnalyticsRef.current = null;
    exportAttemptCountRef.current = 0;
    usedActionsRef.current.clear();
    editActionCountRef.current = 0;
    latestExportRef.current = null;
    if (controlEventTimerRef.current) {
      clearTimeout(controlEventTimerRef.current);
      controlEventTimerRef.current = null;
    }
    pendingControlChangeRef.current = null;
  }, [recordEditorAction]);

  const handleDownload = useCallback(() => {
    if (!result) return;
    downloadExportResult(result);
    const latestExport = latestExportRef.current;
    if (latestExport) latestExport.downloadClickCount += 1;
    captureAnalyticsEvent("download_clicked", {
      ...toolContext,
      task_attempt_id: latestExport?.taskAttemptId ?? taskAttemptIdRef.current ?? undefined,
      export_id: latestExport?.exportId,
      download_click_index: latestExport?.downloadClickCount,
      ms_since_result: latestExport
        ? Math.round(performance.now() - latestExport.completedAt)
        : undefined,
      output_format: result.format,
      result: "success",
    });
  }, [result, toolContext]);

  // Zoom controls
  const handleZoomIn = useCallback(() => {
    autoFitZoomRef.current = false;
    setZoom((prev) => Math.min(prev * 1.25, 5));
  }, []);

  const handleZoomOut = useCallback(() => {
    autoFitZoomRef.current = false;
    setZoom((prev) => Math.max(prev / 1.25, 0.1));
  }, []);

  const handleZoomReset = useCallback(() => {
    autoFitZoomRef.current = true;
    setZoom(image ? calculateFitZoom(image.naturalWidth || image.width, image.naturalHeight || image.height) : 1);
    setPan({ x: 0, y: 0 });
  }, [calculateFitZoom, image]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (stage !== "edit") return;
      // Prevent shortcuts when typing in input
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      // Undo/Redo
      if ((e.metaKey || e.ctrlKey) && e.key === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }

      // Tool shortcuts
      switch (e.key.toLowerCase()) {
        case "v":
          handleToolChange("select");
          break;
        case "c":
          handleToolChange("crop");
          break;
        case "a":
          handleToolChange("adjustments");
          break;
        case "f":
          handleToolChange("filters");
          break;
        case "d":
          handleToolChange("draw");
          break;
        case "t":
          handleToolChange("text");
          break;
        case "s":
          handleToolChange("shapes");
          break;
        case "e":
          handleToolChange("export");
          break;
        case "=":
        case "+":
          handleZoomIn();
          break;
        case "-":
          handleZoomOut();
          break;
        case "0":
          handleZoomReset();
          break;
        case "delete":
        case "backspace":
          if (selectedTextId) {
            handleRemoveText(selectedTextId);
          } else if (selectedShapeId) {
            handleRemoveShape(selectedShapeId);
          }
          break;
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    handleUndo,
    handleRedo,
    handleZoomIn,
    handleZoomOut,
    handleZoomReset,
    selectedTextId,
    selectedShapeId,
    handleRemoveText,
    handleRemoveShape,
    handleToolChange,
    stage,
  ]);

  useEffect(() => {
    if (stage === "upload" || task?.kind !== "editor") return;
    const confirmLeave = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return;
      const link = event.target.closest<HTMLAnchorElement>("a[href]");
      if (!link || link.target === "_blank" || link.hasAttribute("download") || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      if (!window.confirm("Leave the editor? Your current image and edits will be lost.")) {event.preventDefault(); event.stopPropagation();}
    };
    const beforeUnload = (event: BeforeUnloadEvent) => {event.preventDefault();};
    document.addEventListener("click", confirmLeave, true);
    window.addEventListener("beforeunload", beforeUnload);
    return () => {document.removeEventListener("click", confirmLeave, true); window.removeEventListener("beforeunload", beforeUnload);};
  }, [stage, task]);

  // Render panel based on active tool
  const renderPanel = () => {
    switch (activeTool) {
      case "adjustments":
        return (
          <AdjustmentsPanel
            adjustments={adjustments}
            locale={locale}
            onAdjustmentsChange={handleAdjustmentsChange}
            onRotate={handleRotate}
            onFlipX={handleFlipX}
            onFlipY={handleFlipY}
            visibleAdjustmentKeys={task?.focus?.adjustmentKeys}
            showTransform={!task?.focus?.hideTransform}
            onComplete={task && task.kind !== "editor" ? () => void completeProcessing(null) : undefined}
            isExporting={isExporting}
          />
        );
      case "filters":
        return (
          <FiltersPanel
            activeFilter={activeFilter}
            locale={locale}
            onApplyFilter={handleApplyFilter}
            previewImage={originalImage}
            visibleFilterIds={task?.focus?.filterIds}
            onComplete={task && task.kind !== "editor" ? () => void completeProcessing(null) : undefined}
            isExporting={isExporting}
          />
        );
      case "draw":
        return (
          <DrawingPanel
            settings={drawingSettings}
            locale={locale}
            onSettingsChange={(s) =>
              setDrawingSettings((prev) => ({ ...prev, ...s }))
            }
            onClearDrawings={handleClearDrawings}
          />
        );
      case "text":
        return (
          <TextPanel
            settings={textSettings}
            locale={locale}
            onSettingsChange={(s) =>
              setTextSettings((prev) => ({ ...prev, ...s }))
            }
            texts={texts}
            selectedTextId={selectedTextId}
            onSelectText={setSelectedTextId}
            onUpdateText={handleUpdateText}
            onRemoveText={handleRemoveText}
            onAddText={handleAddNewText}
          />
        );
      case "shapes":
        return (
          <ShapesPanel
            settings={shapeSettings}
            locale={locale}
            onSettingsChange={(s) =>
              setShapeSettings((prev) => ({ ...prev, ...s }))
            }
            shapes={shapes}
            selectedShapeId={selectedShapeId}
            onSelectShape={setSelectedShapeId}
            onRemoveShape={handleRemoveShape}
            onUpdateShape={handleUpdateShape}
          />
        );
      case "crop":
        return (
          <CropPanel
            aspectRatio={aspectRatio}
            locale={locale}
            onAspectRatioChange={handleAspectRatioChange}
            onApplyCrop={handleApplyCrop}
            completeLabel={task?.kind === "editor" ? "Apply crop" : "Crop image"}
            errorMessage={exportError}
            isCropActive={activeTool === "crop"}
            hasCropRect={!!cropRect}
            cropRect={cropRect}
            allowedAspectRatios={task?.focus?.allowedAspectRatios}
            lockedAspectRatio={task?.focus?.lockedAspectRatio}
            isExporting={isExporting}
          />
        );
      case "export":
        return (
          <ExportPanel
            settings={exportSettings}
            locale={locale}
            errorMessage={exportError}
            onSettingsChange={handleExportSettingsChange}
            onExport={handleExport}
            isExporting={isExporting}
            imageWidth={image?.width ?? 0}
            imageHeight={image?.height ?? 0}
          />
        );
      case "compress":
        if (!image || !sourceFile) return null;
        return (
          <CompressionPanel
            sourceFile={sourceFile}
            locale={locale}
            settings={compressionSettings}
            onSettingsChange={handleCompressionSettingsChange}
            onCompress={handleCompress}
            isCompressing={isCompressing}
            errorMessage={compressionError}
            imageWidth={image.naturalWidth || image.width}
            imageHeight={image.naturalHeight || image.height}
            fixedTargetKb={task?.focus?.compressionTargetKb}
            fixedTargetBytes={task?.focus?.compressionTargetBytes}
          />
        );
      case "resize":
        if (!image || !sourceFile) return null;
        return (
          <ResizePanel
            locale={locale}
            sourceFile={sourceFile}
            settings={resizeSettings}
            onSettingsChange={handleResizeSettingsChange}
            onResize={handleResize}
            isResizing={isResizing}
            errorMessage={resizeError}
            imageWidth={image.naturalWidth || image.width}
            imageHeight={image.naturalHeight || image.height}
            lockedDimensions={task?.focus?.resizeDimensions}
            squareOnly={task?.focus?.squareOutput}
            generalResize={task?.slug === "resize-image"}
            lockedFormat={task?.slug === "resize-image" ? undefined : preservedOutputFormat(sourceFile)}
            allowedResizeModes={task?.focus?.allowedResizeModes}
            lockedResizeMode={task?.focus?.lockedResizeMode}
            hideStretch={Boolean(task?.focus?.squareOutput || task?.focus?.resizeDimensions)}
          />
        );
      default:
        return null;
    }
  };

  const rootClassName =
    stage === "upload"
      ? `flex w-full flex-col bg-[var(--sit-surface)] ${embedded ? "min-h-[340px] sm:min-h-[400px]" : "min-h-[480px]"}`
      : task?.kind === "editor"
        ? "fixed inset-x-0 bottom-0 top-[64px] sm:top-[72px] z-30 flex flex-col overflow-hidden bg-[var(--sit-surface)]"
        : "fixed inset-0 z-[70] flex h-[100dvh] w-screen flex-col overflow-hidden bg-[var(--sit-surface)]";

  return (
    <div className={rootClassName} data-workflow-stage={stage} data-editor-workspace={task?.kind === "editor" && stage !== "upload" ? "true" : undefined} data-tool-active={stage !== "upload" ? "true" : "false"}>
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        onChange={handleFileUpload}
        className="hidden"
      />

      {compressResized && result && "resize" in result ? (
        <ResizeCompression source={result} locale={locale} onReturn={() => {
          setCompressResized(false);
          requestAnimationFrame(() => document.querySelector<HTMLButtonElement>("[data-compress-resized]")?.focus());
        }} />
      ) : stage === "result" && result ? (
        <ResultStage
          locale={locale}
          result={result}
          onDownload={handleDownload}
          onEditAgain={handleEditAgain}
          onStartOver={handleStartOver}
          relatedHref={relatedSquareTool && localizeHref(relatedSquareTool.href, locale)}
          relatedLabel={relatedSquareTool?.label}
          onCompressResized={task?.slug === "resize-image" && "resize" in result ? () => setCompressResized(true) : undefined}
        />
      ) : (
        <>
          {image && (!task || task.kind === "editor") && (
                      <Toolbar
                        fileInputRef={fileInputRef}
                        locale={locale}
                        activeTool={activeTool}
                        onToolChange={handleToolChange}
                        onUndo={handleUndo}
                        onRedo={handleRedo}
                        canUndo={historyIndex > 0}
                        canRedo={historyIndex < history.length - 1}
                        visibleTools={task?.focus?.allowedTools}
                      />
          )}
          {/* Main content */}
          <div className="flex min-h-0 flex-1 flex-col md:flex-row overflow-hidden">
            {/* Canvas area */}
            <div ref={canvasContainerRef} className="relative flex flex-1 flex-col min-h-0">
              {image ? (
                <>
                  {/* Focused task controls replace the generic editor toolbar on task pages. */}
                  {task && task.kind !== "editor" ? (
                    <TaskToolbar
                      locale={locale}
                      title={task.title}
                      fileInputRef={fileInputRef}
                      returnHref={localePath(`/${task.slug}`, locale)}
                      relatedHref={relatedSquareTool && localizeHref(relatedSquareTool.href, locale)}
                      relatedLabel={relatedSquareTool?.label}
                      activeTool={activeTool}
                      allowedTools={task.focus?.allowedTools}
                      onToolChange={handleToolChange}
                      toolLabels={{ crop: editorText(locale, "Crop photo"), resize: editorText(locale, "Resize output") }}
                      onComplete={
                        activeTool === "adjustments" || activeTool === "filters" ||
                        task.operation === "crop" ||
                        task.operation === "compression" ||
                        task.operation === "resize"
                          ? undefined
                          : () => void completeProcessing(null)
                      }
                    />
                  ) : (
                    null
                  )}

                  {/* Canvas */}
                  <Canvas
                    hideHud={task?.kind === "editor"}
                    locale={locale}
                    image={image}
                    adjustments={adjustments}
                    transform={transform}
                    activeTool={activeTool}
                    zoom={zoom}
                    onZoomIn={handleZoomIn}
                    onZoomOut={handleZoomOut}
                    onZoomReset={handleZoomReset}
                    onZoomChange={handleGestureZoom}
                    pan={pan}
                    onPanChange={setPan}
                    cropRect={cropRect}
                    onCropRectChange={setCropRect}
                    aspectRatio={aspectRatio}
                    drawingPaths={drawingPaths}
                    onAddDrawingPath={handleAddDrawingPath}
                    drawingSettings={drawingSettings}
                    texts={texts}
                    onAddText={handleAddText}
                    onUpdateText={handleUpdateText}
                    selectedTextId={selectedTextId}
                    onSelectText={setSelectedTextId}
                    textSettings={textSettings}
                    shapes={shapes}
                    onAddShape={handleAddShape}
                    onUpdateShape={handleUpdateShape}
                    selectedShapeId={selectedShapeId}
                    onSelectShape={setSelectedShapeId}
                    shapeSettings={shapeSettings}
                    onDragEnd={saveToHistory}
                  />
                  {task?.kind === "editor" && <div className="flex shrink-0 items-center justify-center gap-1 border-t border-[var(--sit-line)] bg-white py-1"><button type="button" title={editorText(locale, "Zoom Out (-)")} aria-label={editorText(locale, "Zoom out")} onClick={handleZoomOut} className="h-11 w-11 rounded-lg text-xl hover:bg-[var(--sit-blue-surface)]">−</button><button type="button" title={editorText(locale, "Reset Zoom (0)")} onClick={handleZoomReset} className="min-h-11 rounded-lg px-3 text-xs font-medium tabular-nums hover:bg-[var(--sit-blue-surface)]">{editorText(locale, `Fit · ${Math.round(zoom*100)}%`)}</button><button type="button" title={editorText(locale, "Zoom In (+)")} aria-label={editorText(locale, "Zoom in")} onClick={handleZoomIn} className="h-11 w-11 rounded-lg text-xl hover:bg-[var(--sit-blue-surface)]">+</button></div>}
                </>
              ) : (
                /* Upload prompt */
                <UploadZone
                  locale={locale}
                  onFileSelect={handleFileSelect}
                  onOpenFile={() => fileInputRef.current?.click()}
                  isLoading={isLoading}
                  taskTitle={task?.uploadHeading}
                  taskDescription={task?.kind === "editor" ? undefined : task?.intro}
                  errorMessage={uploadError}
                />
              )}
            </div>

            {/* Side panel - bottom on mobile, side on desktop */}
            {image && activeTool !== "select" && (
              <aside className={`flex flex-col h-auto max-h-[min(34dvh,260px)] min-h-0 w-full shrink-0 md:h-full md:max-h-none md:w-[300px]`}>
                {task?.kind === "editor" && <div className="flex shrink-0 items-center justify-between border-t border-[var(--sit-line)] bg-white px-4 py-2 [@media(max-height:500px)]:py-0 md:border-l md:border-t-0"><h2 className="text-sm font-semibold text-[#172554]">{editorText(locale, ({crop:"Crop",resize:"Resize",adjustments:"Adjust",filters:"Filters",draw:"Draw",text:"Text",shapes:"Shapes",export:"Download",select:"",compress:"Compress"})[activeTool])}</h2><button type="button" aria-label={editorText(locale, "Close settings")} onClick={()=>handleToolChange("select")} className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-[var(--sit-blue-surface)] focus-visible:outline-2 focus-visible:outline-[#4264d8]"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>}
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{exportError && activeTool !== "crop" && activeTool !== "export" && <p role="alert" className="px-4 py-3 text-sm text-red-600">{editorText(locale, exportError)}</p>}{renderPanel()}</div>
              </aside>
            )}
          </div>
        </>
      )}
    </div>
  );
}
