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
  resizeCropRect,
  type CropHandle,
} from "@/lib/crop";
import { renderCompositeToCanvas } from "@/lib/render";

interface CanvasProps {
  image: HTMLImageElement | null;
  adjustments: Adjustments;
  transform: Transform;
  activeTool: Tool;
  zoom: number;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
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
  image,
  adjustments,
  transform,
  activeTool,
  zoom,
  onZoomIn,
  onZoomOut,
  onZoomReset,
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
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasWrapperRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const activePointerIdRef = useRef<number | null>(null);

  const [isDrawing, setIsDrawing] = useState(false);
  const [currentPath, setCurrentPath] = useState<{ x: number; y: number }[]>([]);
  const [isPanning, setIsPanning] = useState(false);
  const [lastPanPoint, setLastPanPoint] = useState({ x: 0, y: 0 });
  const [cropStart, setCropStart] = useState<{ x: number; y: number } | null>(null);
  const [shapeStart, setShapeStart] = useState<{ x: number; y: number } | null>(null);
  const [currentShape, setCurrentShape] = useState<ShapeOverlay | null>(null);
  const [draggingText, setDraggingText] = useState<string | null>(null);
  const [draggingShape, setDraggingShape] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [cropHandle, setCropHandle] = useState<CropHandle | null>(null);
  const [hoveredCropHandle, setHoveredCropHandle] = useState<CropHandle | null>(null);
  const [initialCropRect, setInitialCropRect] = useState<CropRect | null>(null);
  const pointerModeRef = useRef<PointerMode | null>(null);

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
      const handleSize = Math.max(10, Math.min(18, Math.min(width, height) / 55));
      ctx.fillStyle = "#ffffff";
      for (const [x, y] of handles) {
        ctx.fillRect(x - handleSize / 2, y - handleSize / 2, handleSize, handleSize);
      }
    }

    if (selectedTextId) {
      const text = texts.find((item) => item.id === selectedTextId);
      if (text) {
        ctx.save();
        ctx.font = `${text.italic ? "italic " : ""}${text.bold ? "bold " : ""}${text.fontSize}px ${text.fontFamily}`;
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
  }, [image, activeTool, cropRect, selectedTextId, texts, selectedShapeId, shapes]);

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
      const imagePerCssPixel = canvasRef.current.width / Math.max(1, wrapperRect.width);
      const hitRadius = Math.max(22, 24 * imagePerCssPixel);
      const handles: Array<{ x: number; y: number; name: Exclude<CropHandle, "move"> }> = [
        { x: cropRect.x, y: cropRect.y, name: "nw" },
        { x: cropRect.x + cropRect.width / 2, y: cropRect.y, name: "n" },
        { x: cropRect.x + cropRect.width, y: cropRect.y, name: "ne" },
        { x: cropRect.x + cropRect.width, y: cropRect.y + cropRect.height / 2, name: "e" },
        { x: cropRect.x + cropRect.width, y: cropRect.y + cropRect.height, name: "se" },
        { x: cropRect.x + cropRect.width / 2, y: cropRect.y + cropRect.height, name: "s" },
        { x: cropRect.x, y: cropRect.y + cropRect.height, name: "sw" },
        { x: cropRect.x, y: cropRect.y + cropRect.height / 2, name: "w" },
      ];

      const nearest = handles.find((handle) => {
        const dx = coords.x - handle.x;
        const dy = coords.y - handle.y;
        return dx * dx + dy * dy <= hitRadius * hitRadius;
      });
      if (nearest) return nearest.name;

      if (
        coords.x >= cropRect.x &&
        coords.x <= cropRect.x + cropRect.width &&
        coords.y >= cropRect.y &&
        coords.y <= cropRect.y + cropRect.height
      ) {
        return "move";
      }
      return null;
    },
    [cropRect],
  );

  const getTextAtPoint = useCallback(
    (coords: { x: number; y: number }) => {
      for (const text of texts) {
        const measureCanvas = document.createElement("canvas");
        const ctx = measureCanvas.getContext("2d");
        if (!ctx) continue;
        ctx.font = `${text.italic ? "italic " : ""}${text.bold ? "bold " : ""}${text.fontSize}px ${text.fontFamily}`;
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
      setCropStart(null);
      setCropHandle(null);
      setInitialCropRect(null);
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
      if (!image || activePointerIdRef.current !== null) return;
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

      if (activeTool === "select") {
        setIsPanning(true);
        setLastPanPoint({ x: event.clientX, y: event.clientY });
        pointerModeRef.current = "pan";
        return;
      }

      if (activeTool === "crop") {
        const handle = getCropHandle(coords);
        if (cropRect && handle) {
          setCropHandle(handle);
          setInitialCropRect({ ...cropRect });
          setCropStart(coords);
          pointerModeRef.current = "crop";
        } else {
          setCropStart(coords);
          setCropHandle(null);
          setInitialCropRect(null);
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
    ],
  );

  const handlePointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!image) return;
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

      if (activeTool === "crop" && cropStart) {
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
      cropStart,
      draggingShape,
      draggingText,
      dragOffset,
      getCanvasCoords,
      getCropHandle,
      image,
      initialCropRect,
      isDrawing,
      isPanning,
      lastPanPoint,
      onCropRectChange,
      onPanChange,
      onUpdateShape,
      onUpdateText,
      pan,
      shapeSettings,
      shapeStart,
    ],
  );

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
      <div className="flex min-h-0 flex-1 items-center justify-center bg-[#f5f5f2]">
        <p className="text-sm text-[#555a54]">No image loaded</p>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="relative min-h-0 flex-1 w-full overflow-hidden bg-[#e9eae5] touch-none"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishPointer}
      onPointerCancel={finishPointer}
      onPointerLeave={() => {
        if (activePointerIdRef.current === null) setHoveredCropHandle(null);
      }}
      style={{ cursor: getCursor() }}
    >
      <div className="absolute inset-0 bg-[#e9eae5]" />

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

      <div
        className="absolute bottom-4 left-4 z-10 flex items-center divide-x divide-[#e1e2dc] border border-[#d4d5cf] bg-white/90 text-xs text-[#666c64] shadow-sm backdrop-blur-sm"
        onPointerDown={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          onClick={onZoomOut}
          title="Zoom out (-)"
          aria-label="Zoom out"
          className="flex h-7 w-7 items-center justify-center text-base leading-none transition-colors hover:bg-[#f0f1ed] hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4264d8] disabled:cursor-not-allowed disabled:opacity-40"
        >
          −
        </button>
        <button
          type="button"
          onClick={onZoomReset}
          title="Reset zoom (0)"
          className="flex h-7 min-w-[52px] items-center justify-center px-2 font-medium tabular-nums transition-colors hover:bg-[#f0f1ed] hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4264d8]"
        >
          {Math.round(zoom * 100)}%
        </button>
        <button
          type="button"
          onClick={onZoomIn}
          title="Zoom in (+)"
          aria-label="Zoom in"
          className="flex h-7 w-7 items-center justify-center text-base leading-none transition-colors hover:bg-[#f0f1ed] hover:text-[#1e211e] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#4264d8] disabled:cursor-not-allowed disabled:opacity-40"
        >
          +
        </button>
      </div>
      <div className="absolute bottom-4 right-4 border border-[#d4d5cf] bg-white/90 px-2.5 py-1.5 text-xs capitalize text-[#666c64] shadow-sm">
        {activeTool}
      </div>
    </div>
  );
}
