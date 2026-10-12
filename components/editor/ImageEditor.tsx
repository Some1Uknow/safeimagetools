"use client";
import type { MessageBundle } from "../../lib/i18n/messages";
import { I18nProvider, useI18n } from "../i18n/I18nProvider";


import React, { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { supportedCanvasFormat } from "@/lib/browser-capabilities";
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
import { UploadZone } from "./UploadZone";
import { TaskToolbar } from "./TaskToolbar";
import { ResultStage } from "./ResultStage";
import { CompressionPanel } from "./CompressionPanel";
import { ResizePanel } from "./ResizePanel";
import { getTaskInitialState } from "@/lib/tools";
import type { ToolDefinition } from "@/lib/tools";
import { createInitialCropRect } from "@/lib/crop";
import { renderCompositeToCanvas } from "@/lib/render";
import {
  captureAnalyticsEvent,
  getToolAnalyticsContext,
} from "@/lib/analytics";

const IMAGE_FILE_NAME_PATTERN = /\.(?:avif|bmp|gif|jpe?g|png|svg|webp)$/i;

type WorkflowStage = "upload" | "edit" | "result";

function isImageFile(file: File) {
  return file.type.startsWith("image/") || IMAGE_FILE_NAME_PATTERN.test(file.name);
}

function getCompressionErrorMessage(error: unknown, t: ReturnType<typeof useI18n>["t"]) {
  if (!(error instanceof CompressionError)) {
    return "Your browser couldn't create the compressed image. Try WebP/JPEG or another image.";
  }

  switch (error.code) {
    case "invalid-target":
      return t("error.minimumTarget", { minimum: MIN_COMPRESSION_TARGET_KB });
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
  }
  return "canvas_error" as const;
}

function getResizeErrorMessage(error: unknown, t: ReturnType<typeof useI18n>["t"]) {
  if (!(error instanceof ResizeError)) {
    return "Your browser couldn't create the resized image. Try another image or smaller dimensions.";
  }

  switch (error.code) {
    case "invalid-dimensions":
      return t("error.dimensions", { minimum: 1, maximum: 16384 });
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
  }
  return "canvas_error" as const;
}

interface ImageEditorProps {
  task?: ToolDefinition;
  embedded?: boolean;
}

function ImageEditorContent({ task, embedded = false }: ImageEditorProps) {
  const { t, tx } = useI18n();

  // Image state
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    document.documentElement.dataset.imageSessionDirty = image ? "true" : "false";
    return () => { delete document.documentElement.dataset.imageSessionDirty; };
  }, [image]);
  const [originalImage, setOriginalImage] = useState<HTMLImageElement | null>(null);
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [stage, setStage] = useState<WorkflowStage>("upload");
  const [result, setResult] = useState<ExportResult | CompressionResult | ResizeResult | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isLoading, setIsLoading] = useState(false);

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

  // Undo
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
      // Reset restoring flag after React batch completes
      setTimeout(() => {
        isRestoringRef.current = false;
      }, 0);
    }
  }, [history, historyIndex]);

  // Redo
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
      // Reset restoring flag after React batch completes
      setTimeout(() => {
        isRestoringRef.current = false;
      }, 0);
    }
  }, [history, historyIndex]);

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

  const toolContext = useMemo(() => getToolAnalyticsContext(task), [task]);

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
    setCompressionSettings({
      targetKb: getInitialCompressionTargetKb(
        file,
        task?.focus?.compressionTargetKb,
      ),
      format: supportedCanvasFormat(getDefaultCompressionFormat(file), "jpeg"),
    });
    setCompressionError(null);
    setIsCompressing(false);

    const sourceWidth = img.naturalWidth || img.width;
    const sourceHeight = img.naturalHeight || img.height;
    const lockedResizeDimensions = task?.focus?.resizeDimensions;
    const squareResizeSize = task?.focus?.squareOutput
      ? Math.min(sourceWidth, sourceHeight)
      : undefined;
    setResizeSettings({
      width: lockedResizeDimensions?.width ?? squareResizeSize ?? sourceWidth,
      height: lockedResizeDimensions?.height ?? squareResizeSize ?? sourceHeight,
      lockAspectRatio: !lockedResizeDimensions && !task?.focus?.squareOutput,
      format: task?.focus?.resizeFormat ?? supportedCanvasFormat(getDefaultResizeFormat(file), "png"),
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

    if (toolContext) {
      captureAnalyticsEvent("image_loaded", toolContext);
      captureAnalyticsEvent("task_state_applied", toolContext);
    }
  }, [task, toolContext]);

  const readFileIntoEditor = useCallback(
    (file: File) => {
      if (!isImageFile(file)) {
        setUploadError("Choose a browser-readable image file such as PNG, JPG, WebP, GIF, SVG, BMP, or AVIF.");
        return;
      }

      setIsLoading(true);
      setUploadError(null);
      setExportError(null);
      if (toolContext) {
        captureAnalyticsEvent("upload_started", toolContext);
      }

      const reader = new FileReader();
      reader.onerror = () => {
        setIsLoading(false);
        setUploadError("The image could not be read. Choose another file and try again.");
      };
      reader.onload = (event) => {
        const img = new Image();
        img.onerror = () => {
          setIsLoading(false);
          setUploadError("This image could not be decoded by your browser.");
        };
        img.onload = () => loadImageToEditor(img, file);
        img.src = event.target?.result as string;
      };
      reader.readAsDataURL(file);
    },
    [loadImageToEditor, toolContext],
  );

  // Handle file upload
  const handleFileUpload = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) readFileIntoEditor(file);
      e.target.value = "";
    },
    [readFileIntoEditor],
  );

  // Handle file select from UploadZone
  const handleFileSelect = useCallback(
    (file: File) => readFileIntoEditor(file),
    [readFileIntoEditor],
  );

  const controlEventTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (controlEventTimerRef.current) {
        clearTimeout(controlEventTimerRef.current);
      }
    };
  }, []);

  const scheduleControlEvent = useCallback(
    (controlKey: string, controlValue: number | string) => {
      if (controlEventTimerRef.current) {
        clearTimeout(controlEventTimerRef.current);
      }

      controlEventTimerRef.current = setTimeout(() => {
        captureAnalyticsEvent("control_changed", {
          ...toolContext,
          control_key: controlKey,
          control_value: controlValue,
        });
      }, 400);
    },
    [toolContext],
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
        captureAnalyticsEvent("control_changed", {
          ...toolContext,
          control_key: "filter",
          control_value: filterId,
        });
      }
    },
    [toolContext],
  );

  const completeProcessing = useCallback(
    async (cropOverride: CropRect | null = cropRect) => {
      if (!image) return;

      setIsExporting(true);
      setExportError(null);
      captureAnalyticsEvent("export_started", {
        ...toolContext,
        output_format: exportSettings.format,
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
        captureAnalyticsEvent("export_completed", {
          ...toolContext,
          output_format: exportSettings.format,
          result: "success",
        });
        captureAnalyticsEvent("result_viewed", {
          ...toolContext,
          output_format: exportSettings.format,
        });
      } catch (error) {
        console.error("Export failed:", error);
        setExportError("The image could not be created. Try a smaller image or selection and try again.");
        captureAnalyticsEvent("export_failed", {
          ...toolContext,
          output_format: exportSettings.format,
          result: "failure",
          failure_category: "canvas_error",
        });
      } finally {
        setIsExporting(false);
      }
    },
    [
      adjustments,
      cropRect,
      drawingPaths,
      exportSettings,
      image,
      shapes,
      texts,
      toolContext,
      transform,
    ],
  );

  const handleToolChange = useCallback(
    (nextTool: Tool) => {
      const allowedTools = task?.focus?.allowedTools;
      if (allowedTools && !allowedTools.includes(nextTool)) return;
      if (nextTool === "crop" && image && !cropRect) {
        const width = image.naturalWidth || image.width;
        const height = image.naturalHeight || image.height;
        setCropRect(createInitialCropRect(image, aspectRatio) ?? { x: width * 0.08, y: height * 0.08, width: width * 0.84, height: height * 0.84 });
      }
      setActiveTool(nextTool);
    },
    [task, image, cropRect, aspectRatio],
  );

  // Handle transform
  const handleRotate = useCallback((degrees: number) => {
    setTransform((prev) => ({
      ...prev,
      rotation: (prev.rotation + degrees) % 360,
    }));
    saveToHistory();
  }, [saveToHistory]);

  const handleFlipX = useCallback(() => {
    setTransform((prev) => ({ ...prev, flipX: !prev.flipX }));
    saveToHistory();
  }, [saveToHistory]);

  const handleFlipY = useCallback(() => {
    setTransform((prev) => ({ ...prev, flipY: !prev.flipY }));
    saveToHistory();
  }, [saveToHistory]);

  // Handle crop
  const handleApplyCrop = useCallback(async () => {
    if (!image || !cropRect) return;

    if (task && task.kind !== "editor" && (!task.focus?.continueAfterCrop || task.slug === "square-image")) {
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
          width: task?.focus?.resizeDimensions?.width ?? squareSize,
          height: task?.focus?.resizeDimensions?.height ?? (task?.focus?.squareOutput ? squareSize : nextHeight),
          lockAspectRatio: false,
        };
      });
      setActiveTool(task?.focus?.continueAfterCrop ? "resize" : "select");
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
    shapes,
    task,
    texts,
    transform,
  ]);

  const handleAspectRatioChange = useCallback((ratio: AspectRatio) => {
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
  }, [image]);

  const handleGestureZoom = useCallback((nextZoom: number) => {
    autoFitZoomRef.current = false;
    setZoom(nextZoom);
  }, []);

  // Handle drawing
  const handleAddDrawingPath = useCallback(
    (path: DrawingPath) => {
      setDrawingPaths((prev) => [...prev, path]);
      saveToHistory();
    },
    [saveToHistory],
  );

  const handleClearDrawings = useCallback(() => {
    setDrawingPaths([]);
    saveToHistory();
  }, [saveToHistory]);

  // Handle text
  const handleAddText = useCallback(
    (text: TextOverlay) => {
      setTexts((prev) => [...prev, text]);
      saveToHistory();
    },
    [saveToHistory],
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
      setTexts((prev) => prev.filter((t) => t.id !== id));
      if (selectedTextId === id) setSelectedTextId(null);
      saveToHistory();
    },
    [selectedTextId, saveToHistory],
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
    saveToHistory();
  }, [image, textSettings, saveToHistory]);

  // Handle shapes
  const handleAddShape = useCallback(
    (shape: ShapeOverlay) => {
      setShapes((prev) => [...prev, shape]);
      saveToHistory();
    },
    [saveToHistory],
  );

  const handleRemoveShape = useCallback(
    (id: string) => {
      setShapes((prev) => prev.filter((s) => s.id !== id));
      if (selectedShapeId === id) setSelectedShapeId(null);
      saveToHistory();
    },
    [selectedShapeId, saveToHistory],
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
      setExportSettings((prev) => ({ ...prev, ...nextSettings }));
      if (nextSettings.format) {
        captureAnalyticsEvent("format_selected", {
          ...toolContext,
          output_format: nextSettings.format,
        });
      }
    },
    [toolContext],
  );

  const handleCompressionSettingsChange = useCallback(
    (nextSettings: Partial<CompressionSettings>) => {
      const fixedTargetKb = task?.focus?.compressionTargetKb;
      setCompressionSettings((prev) => ({
        ...prev,
        ...nextSettings,
        ...(fixedTargetKb === undefined ? {} : { targetKb: fixedTargetKb }),
      }));
      setCompressionError(null);

      if (
        fixedTargetKb === undefined &&
        typeof nextSettings.targetKb === "number" &&
        Number.isFinite(nextSettings.targetKb)
      ) {
        scheduleControlEvent("target_kb", nextSettings.targetKb);
      }
      if (nextSettings.format) {
        captureAnalyticsEvent("format_selected", {
          ...toolContext,
          output_format: nextSettings.format,
          compression_format: nextSettings.format,
        });
      }
    },
    [scheduleControlEvent, toolContext],
  );

  const handleResizeSettingsChange = useCallback(
    (nextSettings: Partial<ResizeSettings>) => {
      const lockedDimensions = task?.focus?.resizeDimensions;
      const lockedFormat = task?.focus?.resizeFormat;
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
        scheduleControlEvent("resize_width", nextSettings.width);
      } else if (typeof nextSettings.height === "number" && Number.isFinite(nextSettings.height)) {
        scheduleControlEvent("resize_height", nextSettings.height);
      }
      if (nextSettings.format) {
        captureAnalyticsEvent("format_selected", {
          ...toolContext,
          output_format: nextSettings.format,
        });
      }
    },
    [scheduleControlEvent, task, toolContext],
  );

  const handleCompress = useCallback(async () => {
    if (!image || !sourceFile) return;

    const { targetKb, format } = compressionSettings;
    if (!Number.isFinite(targetKb) || targetKb < MIN_COMPRESSION_TARGET_KB) {
      setCompressionError(`Choose a target of at least ${MIN_COMPRESSION_TARGET_KB} KB.`);
      return;
    }

    const analyticsContext = {
      ...toolContext,
      output_format: format,
      compression_format: format,
      target_kb: targetKb,
    };
    setCompressionError(null);
    setIsCompressing(true);
    captureAnalyticsEvent("export_started", analyticsContext);

    try {
      const nextResult = await compressImageToTarget({
        image,
        sourceFile,
        targetBytes: Math.round(targetKb * 1024),
        format,
      });
      setResult(nextResult);
      setStage("result");
      captureAnalyticsEvent("export_completed", {
        ...analyticsContext,
        result: "success",
      });
      captureAnalyticsEvent("result_viewed", analyticsContext);
    } catch (error) {
      setCompressionError(getCompressionErrorMessage(error, t));
      captureAnalyticsEvent("export_failed", {
        ...analyticsContext,
        result: "failure",
        failure_category: getCompressionFailureCategory(error),
      });
    } finally {
      setIsCompressing(false);
    }
  }, [compressionSettings, image, sourceFile, toolContext]);

  const handleResize = useCallback(async () => {
    if (!image || !sourceFile) return;

    const { width, height, format } = resizeSettings;
    const analyticsContext = {
      ...toolContext,
      output_format: format,
      resize_width: width,
      resize_height: height,
    };
    setResizeError(null);
    setIsResizing(true);
    captureAnalyticsEvent("export_started", analyticsContext);

    try {
      let resizeSource = image;
      let resizeFile = sourceFile;
      if (task?.kind === "editor") {
        const composite = await exportImage({image, adjustments, transform, drawingPaths, texts, shapes, cropRect, settings: {format: "png", quality: 100, scale: 1}});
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
      });
      setResult(nextResult);
      setStage("result");
      captureAnalyticsEvent("export_completed", {
        ...analyticsContext,
        result: "success",
      });
      captureAnalyticsEvent("result_viewed", analyticsContext);
    } catch (error) {
      setResizeError(getResizeErrorMessage(error, t));
      captureAnalyticsEvent("export_failed", {
        ...analyticsContext,
        result: "failure",
        failure_category: getResizeFailureCategory(error),
      });
    } finally {
      setIsResizing(false);
    }
  }, [image, resizeSettings, sourceFile, toolContext, task, adjustments, transform, drawingPaths, texts, shapes, cropRect]);

  const handleExport = useCallback(() => completeProcessing(cropRect), [completeProcessing, cropRect]);

  const handleStartOver = useCallback(() => {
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
  }, []);

  const handleDownload = useCallback(() => {
    if (!result) return;
    downloadExportResult(result);
    captureAnalyticsEvent("download_clicked", {
      ...toolContext,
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
            onAspectRatioChange={handleAspectRatioChange}
            onApplyCrop={handleApplyCrop}
            completeLabel={tx(task?.kind === "editor" ? "Apply crop" : "Crop image")}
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
            settings={compressionSettings}
            onSettingsChange={handleCompressionSettingsChange}
            onCompress={handleCompress}
            isCompressing={isCompressing}
            errorMessage={compressionError}
            imageWidth={image.naturalWidth || image.width}
            imageHeight={image.naturalHeight || image.height}
            fixedTargetKb={task?.focus?.compressionTargetKb}
          />
        );
      case "resize":
        if (!image || !sourceFile) return null;
        return (
          <ResizePanel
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
            lockedFormat={task?.focus?.resizeFormat}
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
      ? `flex w-full flex-col bg-[#f5f5f2] ${embedded ? "min-h-[340px] sm:min-h-[400px]" : "min-h-[480px]"}`
      : task?.kind === "editor"
        ? "fixed inset-x-0 bottom-0 top-[72px] z-30 flex flex-col overflow-hidden bg-[#f5f5f2]"
        : "fixed inset-0 z-[70] flex h-[100dvh] w-screen flex-col overflow-hidden bg-[#f5f5f2]";

  return (
    <div className={rootClassName} data-workflow-stage={stage}>
      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileUpload}
        className="hidden"
      />

      {stage === "result" && result ? (
        <ResultStage
          result={result}
          onDownload={handleDownload}
          onEditAgain={() => setStage("edit")}
          onStartOver={handleStartOver}
        />
      ) : (
        <>
          {image && (!task || task.kind === "editor") && (
                      <Toolbar
                        fileInputRef={fileInputRef}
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
          <div className="flex flex-1 flex-col md:flex-row overflow-hidden">
            {/* Canvas area */}
            <div ref={canvasContainerRef} className="relative flex flex-1 flex-col min-h-0">
              {image ? (
                <>
                  {/* Focused task controls replace the generic editor toolbar on task pages. */}
                  {task && task.kind !== "editor" ? (
                    <TaskToolbar
                      title={tx(task.title)}
                      fileInputRef={fileInputRef}
                      returnHref={`/${task.slug}`}
                      activeTool={activeTool}
                      allowedTools={task.focus?.allowedTools}
                      onToolChange={handleToolChange}
                      toolLabels={
                        task.slug === "square-image"
                          ? { crop: "Crop to square", resize: "Fit without cropping" }
                          : { crop: "Crop photo", resize: "Resize output" }
                      }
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
                  {task?.kind === "editor" && <div className="flex shrink-0 items-center justify-center gap-1 border-t border-[#ded8e4] bg-white py-1"><button type="button" title={t("m_d88d3254a8e2ac0e")} aria-label={t("m_bc7b631a689b45ca")} onClick={handleZoomOut} className="h-11 w-11 rounded-lg text-xl hover:bg-[#f6f3f8]">−</button><button type="button" title={t("m_c385d71052e5bf82")} onClick={handleZoomReset} className="min-h-11 rounded-lg px-3 text-xs font-medium tabular-nums hover:bg-[#f6f3f8]">{t("m_0f416e3f565a8f35") + " "}{tx(Math.round(zoom*100))}%</button><button type="button" title={t("m_b3504ca6983de3ca")} aria-label={t("m_0e47f09a748fa132")} onClick={handleZoomIn} className="h-11 w-11 rounded-lg text-xl hover:bg-[#f6f3f8]">+</button></div>}
                </>
              ) : (
                /* Upload prompt */
                <UploadZone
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
              <aside className={`flex flex-col h-auto ${task?.kind === "editor" ? "max-h-[42dvh]" : "max-h-[min(34dvh,260px)]"} min-h-0 w-full shrink-0 md:h-full md:max-h-none md:w-[300px]`}>
                {task?.kind === "editor" && <div className="flex shrink-0 items-center justify-between border-t border-[#ded8e4] bg-white px-4 py-2 md:border-l md:border-t-0"><h2 className="text-sm font-semibold text-[#292039]">{tx(({crop:"Crop",resize:"Resize",adjustments:"Adjust",filters:"Filters",draw:"Draw",text:"Text",shapes:"Shapes",export:"Download",select:"",compress:"Compress"})[activeTool])}</h2><button type="button" aria-label={t("m_0ccfef82895026e2")} onClick={()=>handleToolChange("select")} className="flex h-11 w-11 items-center justify-center rounded-lg hover:bg-[#f6f3f8] focus-visible:outline-2 focus-visible:outline-[#6451a1]"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>}
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden">{tx(renderPanel())}</div>
              </aside>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export function ImageEditor({ bundle, paths, ...props }: ImageEditorProps & { bundle: MessageBundle; paths: string[] }) {
  return <I18nProvider bundle={bundle} paths={paths}><ImageEditorContent {...props} /></I18nProvider>;
}
