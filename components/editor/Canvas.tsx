"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import type {
  AspectRatio,
  Adjustments,
  DrawingPath,
  DrawingSettings,
  ShapeOverlay,
  ShapeSettings,
  TextOverlay,
  TextSettings,
  Tool,
  Transform,
  CropRect,
} from "@/lib/types";
import {
  createCropRectFromDrag,
  getAspectRatioValue,
  hitTestCropHandle,
  resizeCropRect,
  type CropHandle,
} from "@/lib/crop";
import { getCanvasTextFont } from "@/lib/text-font";
import { renderCompositeToCanvas } from "@/lib/render";
import { editorText } from "@/lib/i18n/french-editor";

interface CanvasProps {
  hideHud?: boolean;
  locale?: string;
  image: HTMLImageElement | null;
  adjustments: Adjustments;
  transform: Transform;
  activeTool: Tool;
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onZoomChange: (zoom: number) => void;
  pan: { x: number; y: number };
  onPanChange: (pan: { x: number; y: number }) => void;
  cropRect: CropRect | null;
  onCropRectChange: (rect: CropRect | null) => void;
  aspectRatio: AspectRatio;
  drawingPaths: DrawingPath[];
  onAddDrawingPath: (path: DrawingPath) => void;
  drawingSettings: DrawingSettings;
  texts: TextOverlay[];
  onAddText: (text: TextOverlay) => void;
  onUpdateText: (id: string, updates: Partial<TextOverlay>) => void;
  selectedTextId: string | null;
  onSelectText: (id: string | null) => void;
  textSettings: TextSettings;
  shapes: ShapeOverlay[];
  onAddShape: (shape: ShapeOverlay) => void;
  onUpdateShape: (id: string, updates: Partial<ShapeOverlay>) => void;
  selectedShapeId: string | null;
  onSelectShape: (id: string | null) => void;
  shapeSettings: ShapeSettings;
  onDragEnd?: () => void;
}

type PointerMode = "pan" | "crop" | "draw" | "shape" | "text" | "shape-drag" | "text-drag";

const MIN_CROP_SIZE = 24;

function getImageSize(image: HTMLImageElement) {
  return {
    width: image.naturalWidth || image.width,
    height: image.naturalHeight || image.height,
  };
}

export function Canvas({
  hideHud = false,
  locale = "en",
  image,
  adjustments,
  transform,
  activeTool,
  zoom,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  onZoomChange,
  pan,
  onPanChange,
  cropRect,
  onCropRectChange,
  aspectRatio,
  drawingPaths,
  onAddDrawingPath,
  drawingSettings,
  texts,
  onAddText,
  onUpdateText,
  selectedTextId,
  onSelectText,
  textSettings,
  shapes,
  onAddShape,
  onUpdateShape,
  selectedShapeId,
  onSelectShape,
  shapeSettings,
  onDragEnd,
}: CanvasProps) {
  const tx = (text: string) => editorText(locale, text);
  const usesTouchGestures = !["draw", "text", "shapes"].includes(activeTool);
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasWrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const [touchTrace, setTouchTrace] = useState("");

  const [isDrawing, setIsDrawing] = useState(false);
  const [currentPath, setCurrentPath] = useState<{ x: number; y: number }[]>([]);
  const [isPanning, setIsPanning] = useState(false);
  const [lastPanPoint, setLastPanPoint] = useState({ x: 0, y: 0 });
  const cropDragRef = useRef<{ start: { x: number; y: number }; handle: CropHandle | null; rect: CropRect | null } | null>(null);
  const [shapeStart, setShapeStart] = useState<{ x: number; y: number } | null>(null);
  const [currentShape, setCurrentShape] = useState<ShapeOverlay | null>(null);
  const [draggingText, setDraggingText] = useState<string | null>(null);
  const [draggingShape, setDraggingShape] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [cropHandle, setCropHandle] = useState<CropHandle | null>(null);
  const [hoveredCropHandle, setHoveredCropHandle] = useState<CropHandle | null>(null);

  const pointerModeRef = useRef<PointerMode | null>(null);
  const cropBeforeTouchRef = useRef<CropRect | null>(null);
  const touchPointersRef = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ distance: number; zoom: number; pan: { x: number; y: number }; center: { x: number; y: number } } | null>(null);

  useEffect(() => {
    if (!canvasRef.current || !image) return;
    renderCompositeToCanvas(canvasRef.current, {
      image,
      adjustments,
      transform,
      drawingPaths,
      texts,
      shapes,
      currentShape,
    });
  }, [image, adjustments, transform, drawingPaths, texts, shapes, currentShape]);

  useEffect(() => {
    if (!overlayCanvasRef.current || !image) return;

    const canvas = overlayCanvasRef.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const { width, height } = getImageSize(image);
    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);

    if (activeTool === "crop" && cropRect) {
      ctx.fillStyle = "rgba(17, 20, 17, 0.62)";
      ctx.fillRect(0, 0, width, height);
      ctx.clearRect(cropRect.x, cropRect.y, cropRect.width, cropRect.height);

      ctx.strokeStyle = "rgba(255, 255, 255, 0.96)";
      ctx.lineWidth = Math.max(2, width / 900);
      ctx.strokeRect(cropRect.x, cropRect.y, cropRect.width, cropRect.height);

      ctx.strokeStyle = "rgba(255, 255, 255, 0.28)";
      ctx.lineWidth = Math.max(1, width / 1800);
      for (let i = 1; i < 3; i += 1) {
        const x = cropRect.x + (cropRect.width / 3) * i;
        const y = cropRect.y + (cropRect.height / 3) * i;
        ctx.beginPath();
        ctx.moveTo(x, cropRect.y);
        ctx.lineTo(x, cropRect.y + cropRect.height);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cropRect.x, y);
        ctx.lineTo(cropRect.x + cropRect.width, y);
        ctx.stroke();
      }

      const handles = [
        [cropRect.x, cropRect.y],
        [cropRect.x + cropRect.width / 2, cropRect.y],
        [cropRect.x + cropRect.width, cropRect.y],
        [cropRect.x, cropRect.y + cropRect.height / 2],
        [cropRect.x + cropRect.width, cropRect.y + cropRect.height / 2],
        [cropRect.x, cropRect.y + cropRect.height],
        [cropRect.x + cropRect.width / 2, cropRect.y + cropRect.height],
        [cropRect.x + cropRect.width, cropRect.y + cropRect.height],
      ];
      const handleSize = 8 / zoom;
      ctx.fillStyle = "#ffffff";
      for (const [x, y] of handles) {
        ctx.fillRect(x - handleSize / 2, y - handleSize / 2, handleSize, handleSize);
      }
    }

    if (selectedTextId) {
      const text = texts.find((item) => item.id === selectedTextId);
      if (text) {
        ctx.save();
        ctx.font = getCanvasTextFont(text);
        const textWidth = ctx.measureText(text.text).width;
        const textX = text.align === "center" ? text.x - textWidth / 2 : text.align === "right" ? text.x - textWidth : text.x;
        ctx.strokeStyle = "#4264d8";
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.strokeRect(textX - 4, text.y - 4, textWidth + 8, text.fontSize * 1.2 + 8);
        ctx.restore();
      }
    }

    if (selectedShapeId) {
      const shape = shapes.find((item) => item.id === selectedShapeId);
      if (shape) {
        ctx.strokeStyle = "#4264d8";
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 5]);
        ctx.strokeRect(shape.x - 4, shape.y - 4, shape.width + 8, shape.height + 8);
      }
    }
  }, [image, activeTool, cropRect, selectedTextId, texts, selectedShapeId, shapes, zoom]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !image) return;
    const handleWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && activeTool !== "crop") return;
      event.preventDefault();
      const nextZoom = Math.max(0.1, Math.min(5, zoom * Math.exp(-event.deltaY * 0.002)));
      const bounds = container.getBoundingClientRect();
      const center = { x: event.clientX - bounds.left - bounds.width / 2, y: event.clientY - bounds.top - bounds.height / 2 };
      const factor = nextZoom / zoom;
      onZoomChange(nextZoom);
      onPanChange({ x: center.x - (center.x - pan.x) * factor, y: center.y - (center.y - pan.y) * factor });
    };
    container.addEventListener("wheel", handleWheel, { passive: false });
    return () => container.removeEventListener("wheel", handleWheel);
  }, [image, activeTool, zoom, pan, onZoomChange, onPanChange]);

  const getCanvasCoords = useCallback(
    (clientX: number, clientY: number) => {
      if (!canvasWrapperRef.current || !canvasRef.current || !image) return { x: 0, y: 0 };
      const wrapperRect = canvasWrapperRef.current.getBoundingClientRect();
      const canvasWidth = canvasRef.current.width || getImageSize(image).width;
      const canvasHeight = canvasRef.current.height || getImageSize(image).height;
      const scaleX = canvasWidth / Math.max(1, wrapperRect.width);
      const scaleY = canvasHeight / Math.max(1, wrapperRect.height);
      return {
        x: Math.max(0, Math.min(canvasWidth, (clientX - wrapperRect.left) * scaleX)),
        y: Math.max(0, Math.min(canvasHeight, (clientY - wrapperRect.top) * scaleY)),
      };
    },
    [image],
  );

  const getCropHandle = useCallback(
    (coords: { x: number; y: number }): CropHandle | null => {
      if (!cropRect || !canvasWrapperRef.current || !canvasRef.current) return null;
      const wrapperRect = canvasWrapperRef.current.getBoundingClientRect();
      return hitTestCropHandle(cropRect, coords, canvasRef.current.width / Math.max(1, wrapperRect.width));
    },
    [cropRect],
  );

  const getTextAtPoint = useCallback(
    (coords: { x: number; y: number }) => {
      for (const text of texts) {
        const measureCanvas = document.createElement("canvas");
        const ctx = measureCanvas.getContext("2d");
        if (!ctx) continue;
        ctx.font = getCanvasTextFont(text);
        const textWidth = ctx.measureText(text.text).width;
        const x = text.align === "center" ? text.x - textWidth / 2 : text.align === "right" ? text.x - textWidth : text.x;
        if (coords.x >= x && coords.x <= x + textWidth && coords.y >= text.y && coords.y <= text.y + text.fontSize * 1.2) {
          return text;
        }
      }
      return null;
    },
    [texts],
  );

  const getShapeAtPoint = useCallback(
    (coords: { x: number; y: number }) =>
      [...shapes].reverse().find(
        (shape) =>
          coords.x >= shape.x &&
          coords.x <= shape.x + shape.width &&
          coords.y >= shape.y &&
          coords.y <= shape.y + shape.height,
      ) ?? null,
    [shapes],
  );

  const finishPointer = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      touchPointersRef.current.delete(event.pointerId);
      if (pinchRef.current) {
        if (touchPointersRef.current.size === 0) {
          pinchRef.current = null;
          activePointerIdRef.current = null;
        }
        return;
      }
      if (activePointerIdRef.current !== event.pointerId) return;
      const wasDragging = draggingText !== null || draggingShape !== null;
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        // Pointer capture may already have been released by the browser.
      }
      activePointerIdRef.current = null;
      pointerModeRef.current = null;
      setIsPanning(false);
      cropDragRef.current = null;
      setCropHandle(null);

      setDraggingText(null);
      setDraggingShape(null);

      if (wasDragging) onDragEnd?.();

      if (activeTool === "draw" && isDrawing && currentPath.length > 1) {
        onAddDrawingPath({
          id: `path-${Date.now()}`,
          points: currentPath,
          color: drawingSettings.tool === "eraser" ? "#000000" : drawingSettings.color,
          size: drawingSettings.size,
          tool: drawingSettings.tool,
        });
      }

      if (activeTool === "shapes" && currentShape) {
        if (currentShape.width > 5 && currentShape.height > 5) onAddShape(currentShape);
        setCurrentShape(null);
      }

      setIsDrawing(false);
      setCurrentPath([]);
      setShapeStart(null);
    },
    [
      activeTool,
      currentPath,
      currentShape,
      draggingShape,
      draggingText,
      drawingSettings,
      isDrawing,
      onAddDrawingPath,
      onAddShape,
      onDragEnd,
    ],
  );

  const handlePointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!image) return;
      if (event.pointerType === "touch") {
        if (touchPointersRef.current.size === 0) cropBeforeTouchRef.current = cropRect;
        touchPointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (touchPointersRef.current.size === 2) {
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
          const [a, b] = [...touchPointersRef.current.values()];
          const bounds = event.currentTarget.getBoundingClientRect();
          pinchRef.current = {
            distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), zoom, pan,
            center: { x: (a.x + b.x) / 2 - bounds.left - bounds.width / 2, y: (a.y + b.y) / 2 - bounds.top - bounds.height / 2 },
          };
          onCropRectChange(cropBeforeTouchRef.current);
          cropDragRef.current = null;
          setCropHandle(null);

          setIsPanning(false);
          return;
        }
      }
      if (activePointerIdRef.current !== null || pinchRef.current) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      activePointerIdRef.current = event.pointerId;
      const coords = getCanvasCoords(event.clientX, event.clientY);

      if (activeTool === "text" || activeTool === "select") {
        const text = getTextAtPoint(coords);
        if (text) {
          onSelectText(text.id);
          setDraggingText(text.id);
          setDragOffset({ x: coords.x - text.x, y: coords.y - text.y });
          pointerModeRef.current = "text-drag";
          return;
        }
      }

      if (activeTool === "shapes" || activeTool === "select") {
        const shape = getShapeAtPoint(coords);
        if (shape) {
          onSelectShape(shape.id);
          setDraggingShape(shape.id);
          setDragOffset({ x: coords.x - shape.x, y: coords.y - shape.y });
          pointerModeRef.current = "shape-drag";
          return;
        }
      }

      onSelectText(null);
      onSelectShape(null);

      if (activeTool === "select" || !["crop", "draw", "text", "shapes"].includes(activeTool)) {
        setIsPanning(true);
        setLastPanPoint({ x: event.clientX, y: event.clientY });
        pointerModeRef.current = "pan";
        return;
      }

      if (activeTool === "crop") {
        const explicitHandle = (event.target as Element).closest("[data-crop-handle]")?.getAttribute("data-crop-handle");
        const handle = explicitHandle === "se" ? "se" : getCropHandle(coords);
        if (cropRect && handle) {
          setCropHandle(handle);
          cropDragRef.current = { start: coords, handle, rect: { ...cropRect } };
          pointerModeRef.current = "crop";
        } else {
          cropDragRef.current = { start: coords, handle: null, rect: null };
          setCropHandle(null);

          onCropRectChange(null);
          pointerModeRef.current = "crop";
        }
        return;
      }

      if (activeTool === "draw") {
        setIsDrawing(true);
        setCurrentPath([coords]);
        pointerModeRef.current = "draw";
        return;
      }

      if (activeTool === "text") {
        const newText: TextOverlay = {
          id: `text-${Date.now()}`,
          text: textSettings.text || "Double click to edit",
          x: coords.x,
          y: coords.y,
          fontSize: textSettings.fontSize,
          fontFamily: textSettings.fontFamily,
          color: textSettings.color,
          bold: textSettings.bold,
          italic: textSettings.italic,
          align: textSettings.align,
        };
        onAddText(newText);
        onSelectText(newText.id);
        pointerModeRef.current = "text";
        return;
      }

      if (activeTool === "shapes") {
        setShapeStart(coords);
        pointerModeRef.current = "shape";
      }
    },
    [
      activeTool,
      cropRect,
      getCanvasCoords,
      getCropHandle,
      getShapeAtPoint,
      getTextAtPoint,
      image,
      onAddText,
      onCropRectChange,
      onSelectShape,
      onSelectText,
      textSettings,
      zoom,
      pan,
    ],
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!image) return;
      if (event.pointerType === "touch" && touchPointersRef.current.has(event.pointerId)) {
        touchPointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
        const pinch = pinchRef.current;
        if (pinch) {
          event.preventDefault();
          if (touchPointersRef.current.size === 2) {
            const [a, b] = [...touchPointersRef.current.values()];
            const nextZoom = Math.max(0.1, Math.min(5, pinch.zoom * Math.hypot(a.x - b.x, a.y - b.y) / pinch.distance));
            const bounds = event.currentTarget.getBoundingClientRect();
            const center = { x: (a.x + b.x) / 2 - bounds.left - bounds.width / 2, y: (a.y + b.y) / 2 - bounds.top - bounds.height / 2 };
            const factor = nextZoom / pinch.zoom;
            onZoomChange(nextZoom);
            onPanChange({ x: center.x - (pinch.center.x - pinch.pan.x) * factor, y: center.y - (pinch.center.y - pinch.pan.y) * factor });
          }
          return;
        }
      }
      const coords = getCanvasCoords(event.clientX, event.clientY);

      if (activePointerIdRef.current === null) {
        if (activeTool === "crop") setHoveredCropHandle(getCropHandle(coords));
        return;
      }
      if (activePointerIdRef.current !== event.pointerId) return;
      event.preventDefault();

      if (draggingText) {
        onUpdateText(draggingText, { x: coords.x - dragOffset.x, y: coords.y - dragOffset.y });
        return;
      }

      if (draggingShape) {
        onUpdateShape(draggingShape, { x: coords.x - dragOffset.x, y: coords.y - dragOffset.y });
        return;
      }

      if (isPanning) {
        onPanChange({ x: pan.x + event.clientX - lastPanPoint.x, y: pan.y + event.clientY - lastPanPoint.y });
        setLastPanPoint({ x: event.clientX, y: event.clientY });
        return;
      }

      const cropDrag = cropDragRef.current;
      if (activeTool === "crop" && cropDrag) {
        const { start: cropStart, handle: cropHandle, rect: initialCropRect } = cropDrag;
        const ratio = getAspectRatioValue(aspectRatio);
        if (cropHandle && initialCropRect) {
          onCropRectChange(
            resizeCropRect(
              initialCropRect,
              cropHandle,
              { x: coords.x - cropStart.x, y: coords.y - cropStart.y },
              ratio,
              getImageSize(image),
              MIN_CROP_SIZE,
            ),
          );
        } else {
          onCropRectChange(
            createCropRectFromDrag(cropStart, coords, ratio, getImageSize(image), MIN_CROP_SIZE),
          );
        }
        return;
      }

      if (activeTool === "draw" && isDrawing) {
        setCurrentPath((previous) => [...previous, coords]);
        return;
      }

      if (activeTool === "shapes" && shapeStart) {
        const width = coords.x - shapeStart.x;
        const height = coords.y - shapeStart.y;
        setCurrentShape({
          id: `shape-${Date.now()}`,
          type: shapeSettings.type,
          x: width >= 0 ? shapeStart.x : coords.x,
          y: height >= 0 ? shapeStart.y : coords.y,
          width: Math.abs(width),
          height: Math.abs(height),
          fill: shapeSettings.fill,
          fillColor: shapeSettings.fillColor,
          strokeColor: shapeSettings.strokeColor,
          strokeWidth: shapeSettings.strokeWidth,
        });
      }
    },
    [
      activeTool,
      aspectRatio,
      cropHandle,
      draggingShape,
      draggingText,
      dragOffset,
      getCanvasCoords,
      getCropHandle,
      image,
      isDrawing,
      isPanning,
      lastPanPoint,
      onCropRectChange,
      onPanChange,
      onZoomChange,
      onUpdateShape,
      onUpdateText,
      pan,
      shapeSettings,
      shapeStart,
    ],
  );

  const touchHandlersRef = useRef({ down: handlePointerDown, move: handlePointerMove, end: finishPointer });
  touchHandlersRef.current = { down: handlePointerDown, move: handlePointerMove, end: finishPointer };

  useEffect(() => {
    const surface = containerRef.current;
    if (!surface || !image || !usesTouchGestures) return;
    // Native non-passive touch events prevent Safari from taking over a drag/pinch.
    // Touch identifiers remain stable without relying on pointer capture support.
    let movementCount = 0;
    const dispatch = (event: TouchEvent, phase: "down" | "move" | "end") => {
      event.preventDefault();
      if (phase === "down" && event.touches.length === 1) movementCount = 0;
      if (phase === "move") movementCount++;
      if (new URLSearchParams(window.location.search).has("touchdebug")) {
        setTouchTrace(`${event.type} · ${movementCount} moves · ${event.touches.length} fingers · ${event.changedTouches[0]?.clientX.toFixed(0)},${event.changedTouches[0]?.clientY.toFixed(0)}`);
      }
      for (const touch of Array.from(event.changedTouches)) {
        const adapted = {
          pointerType: "touch", pointerId: touch.identifier,
          clientX: touch.clientX, clientY: touch.clientY, target: touch.target,
          currentTarget: {
            getBoundingClientRect: () => surface.getBoundingClientRect(),
            setPointerCapture: () => {}, releasePointerCapture: () => {},
          },
          preventDefault: () => event.preventDefault(),
        } as unknown as React.PointerEvent<HTMLDivElement>;
        touchHandlersRef.current[phase](adapted);
      }
    };
    const start = (event: TouchEvent) => dispatch(event, "down");
    const move = (event: TouchEvent) => dispatch(event, "move");
    const end = (event: TouchEvent) => dispatch(event, "end");
    surface.addEventListener("touchstart", start, { passive: false });
    surface.addEventListener("touchmove", move, { passive: false });
    surface.addEventListener("touchend", end, { passive: false });
    surface.addEventListener("touchcancel", end, { passive: false });
    return () => {
      surface.removeEventListener("touchstart", start);
      surface.removeEventListener("touchmove", move);
      surface.removeEventListener("touchend", end);
      surface.removeEventListener("touchcancel", end);
      touchPointersRef.current.clear();
      pinchRef.current = null;
      activePointerIdRef.current = null;
      cropDragRef.current = null;
    };
  }, [image, activeTool, usesTouchGestures]);

  const getCursor = useCallback(() => {
    if (activeTool === "select") return isPanning ? "grabbing" : "grab";
    if (activeTool === "draw" || activeTool === "shapes") return "crosshair";
    if (activeTool === "text") return "text";
    if (activeTool === "crop") {
      const handle = cropHandle ?? hoveredCropHandle;
      return (
        {
          nw: "nwse-resize",
          se: "nwse-resize",
          ne: "nesw-resize",
          sw: "nesw-resize",
          n: "ns-resize",
          s: "ns-resize",
          e: "ew-resize",
          w: "ew-resize",
          move: "move",
        } satisfies Record<CropHandle, string>
      )[handle ?? "move"];
    }
    return "default";
  }, [activeTool, cropHandle, hoveredCropHandle, isPanning]);

  if (!image) {
    return (
      <div className="flex min-h-0 flex-1 items-center justify-center bg-[var(--sit-surface)]">
        <p className="text-sm text-[var(--sit-muted)]">{tx("No image loaded")}</p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      data-clarity-mask="true"
      className="relative min-h-0 flex-1 w-full overflow-hidden bg-[#e9eae5] touch-none"
      onPointerDown={(event) => { if (!usesTouchGestures || event.pointerType !== "touch") handlePointerDown(event); }}
      onPointerMove={(event) => { if (!usesTouchGestures || event.pointerType !== "touch") handlePointerMove(event); }}
      onPointerUp={(event) => { if (!usesTouchGestures || event.pointerType !== "touch") finishPointer(event); }}
      onPointerCancel={(event) => { if (!usesTouchGestures || event.pointerType !== "touch") finishPointer(event); }}
      onPointerLeave={() => {
        if (activePointerIdRef.current === null) setHoveredCropHandle(null);
      }}
      style={{ cursor: getCursor(), touchAction: "none", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" }}
    >
      <div className="absolute inset-0 bg-[#e9eae5]" />
      {touchTrace && <output className="pointer-events-none absolute left-2 top-2 z-20 bg-white px-2 py-1 text-xs">{touchTrace}</output>}

      <div
        ref={canvasWrapperRef}
        className="absolute left-1/2 top-1/2 origin-center"
        style={{
          transform: `translate(-50%, -50%) translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
        }}
      >
        <canvas
          ref={canvasRef}
          className="block shadow-[0_12px_34px_rgba(28,31,27,0.18)]"
          style={{ maxWidth: "none" }}
        />
        <canvas
          ref={overlayCanvasRef}
          className="pointer-events-none absolute left-0 top-0"
          style={{ maxWidth: "none" }}
        />
        {activeTool === "crop" && cropRect && (
          <div
            aria-hidden="true"
            data-crop-handle="se"
            className="absolute z-10 flex items-center justify-center rounded-full touch-none"
            style={{ left: cropRect.x + cropRect.width, top: cropRect.y + cropRect.height, width: Math.min(44 / zoom, cropRect.width / 2), height: Math.min(44 / zoom, cropRect.height / 2), transform: "translate(-50%, -50%)" }}
          >
            <span className="block rounded-full border-2 border-white bg-[#4264d8] shadow-md" style={{ width: 22 / zoom, height: 22 / zoom, flexShrink: 0 }} />
          </div>
        )}
        {isDrawing && currentPath.length > 1 && (
          <svg
            className="pointer-events-none absolute left-0 top-0"
            width={getImageSize(image).width}
            height={getImageSize(image).height}
            style={{ maxWidth: "none" }}
          >
            <polyline
              points={currentPath.map((point) => `${point.x},${point.y}`).join(" ")}
              fill="none"
              stroke={drawingSettings.tool === "eraser" ? "rgba(255,255,255,0.5)" : drawingSettings.color}
              strokeWidth={drawingSettings.size}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={drawingSettings.tool === "eraser" ? "5,5" : undefined}
            />
          </svg>
        )}
      </div>

      {activeTool !== "crop" && <div
        className={`${hideHud ? "hidden" : "hidden md:flex"} absolute bottom-4 left-4 z-10 items-center divide-x divide-[#e1e2dc] border border-[var(--sit-line)] bg-white/90 text-xs text-[#666c64] shadow-sm backdrop-blur-sm`}
        onPointerDown={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={onZoomOut}
          title={tx("Zoom out (-)")}
          aria-label={tx("Zoom out")}
          className="flex h-7 w-7 items-center justify-center text-base leading-none transition-colors hover:bg-[var(--sit-wash)] hover:text-[var(--sit-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4264d8] disabled:cursor-not-allowed disabled:opacity-40"
        >
          −
        </button>
        <button
          type="button"
          onClick={onZoomReset}
          title={tx("Reset zoom (0)")}
          className="flex h-7 min-w-[52px] items-center justify-center px-2 font-medium tabular-nums transition-colors hover:bg-[var(--sit-wash)] hover:text-[var(--sit-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4264d8]"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          onClick={onZoomIn}
          title={tx("Zoom in (+)")}
          aria-label={tx("Zoom in")}
          className="flex h-7 w-7 items-center justify-center text-base leading-none transition-colors hover:bg-[var(--sit-wash)] hover:text-[var(--sit-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4264d8] disabled:cursor-not-allowed disabled:opacity-40"
        >
          +
        </button>
      </div>}
      <div className={`${hideHud ? "hidden" : "hidden md:block"} absolute bottom-4 right-4 border border-[var(--sit-line)] bg-white/90 px-2.5 py-1.5 text-xs capitalize text-[#666c64] shadow-sm`}>
        {activeTool}
      </div>
    </div>
  );
}
