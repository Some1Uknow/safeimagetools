import type {
  Adjustments,
  CropRect,
  DrawingPath,
  ShapeOverlay,
  TextOverlay,
  Transform,
} from "./types";
import { getCanvasTextFont } from "./text-font";
import { getFilterString } from "./filters";
import { supportsCanvasFilters, applySoftwareCanvasFilters } from "./canvas-filters";
import { applyPostProcessingEffects } from "./image-effects";

export interface RenderOptions {
  image: HTMLImageElement | HTMLCanvasElement;
  adjustments: Adjustments;
  transform: Transform;
  drawingPaths: DrawingPath[];
  texts: TextOverlay[];
  shapes: ShapeOverlay[];
  cropRect?: CropRect | null;
  currentShape?: ShapeOverlay | null;
  scale?: number;
}

export interface RenderDimensions {
  width: number;
  height: number;
  scale: number;
}

function drawShape(ctx: CanvasRenderingContext2D, shape: ShapeOverlay) {
  ctx.save();
  ctx.strokeStyle = shape.strokeColor;
  ctx.lineWidth = shape.strokeWidth;
  ctx.fillStyle = shape.fillColor;

  switch (shape.type) {
    case "rectangle":
      if (shape.fill) ctx.fillRect(shape.x, shape.y, shape.width, shape.height);
      ctx.strokeRect(shape.x, shape.y, shape.width, shape.height);
      break;
    case "circle":
      ctx.beginPath();
      ctx.ellipse(
        shape.x + shape.width / 2,
        shape.y + shape.height / 2,
        Math.abs(shape.width / 2),
        Math.abs(shape.height / 2),
        0,
        0,
        Math.PI * 2,
      );
      if (shape.fill) ctx.fill();
      ctx.stroke();
      break;
    case "triangle":
      ctx.beginPath();
      ctx.moveTo(shape.x + shape.width / 2, shape.y);
      ctx.lineTo(shape.x + shape.width, shape.y + shape.height);
      ctx.lineTo(shape.x, shape.y + shape.height);
      ctx.closePath();
      if (shape.fill) ctx.fill();
      ctx.stroke();
      break;
    case "line":
      ctx.beginPath();
      ctx.moveTo(shape.x, shape.y);
      ctx.lineTo(shape.x + shape.width, shape.y + shape.height);
      ctx.stroke();
      break;
    case "arrow": {
      const headLength = 15;
      const angle = Math.atan2(shape.height, shape.width);
      const endX = shape.x + shape.width;
      const endY = shape.y + shape.height;
      ctx.beginPath();
      ctx.moveTo(shape.x, shape.y);
      ctx.lineTo(endX, endY);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(endX, endY);
      ctx.lineTo(
        endX - headLength * Math.cos(angle - Math.PI / 6),
        endY - headLength * Math.sin(angle - Math.PI / 6),
      );
      ctx.moveTo(endX, endY);
      ctx.lineTo(
        endX - headLength * Math.cos(angle + Math.PI / 6),
        endY - headLength * Math.sin(angle + Math.PI / 6),
      );
      ctx.stroke();
      break;
    }
    case "star": {
      const cx = shape.x + shape.width / 2;
      const cy = shape.y + shape.height / 2;
      const outerRadius = Math.min(shape.width, shape.height) / 2;
      const innerRadius = outerRadius * 0.4;
      ctx.beginPath();
      for (let i = 0; i < 10; i += 1) {
        const radius = i % 2 === 0 ? outerRadius : innerRadius;
        const angle = (Math.PI / 2) * 3 + (i * Math.PI) / 5;
        const x = cx + Math.cos(angle) * radius;
        const y = cy + Math.sin(angle) * radius;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      if (shape.fill) ctx.fill();
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

function getImageSize(image: HTMLImageElement | HTMLCanvasElement) {
  return {
    width: "naturalWidth" in image ? image.naturalWidth || image.width : image.width,
    height: "naturalHeight" in image ? image.naturalHeight || image.height : image.height,
  };
}

function getCropSource(image: HTMLImageElement | HTMLCanvasElement, cropRect?: CropRect | null) {
  const { width: imageWidth, height: imageHeight } = getImageSize(image);
  const x = Math.max(0, Math.min(imageWidth - 1, cropRect?.x ?? 0));
  const y = Math.max(0, Math.min(imageHeight - 1, cropRect?.y ?? 0));
  const width = Math.max(
    1,
    Math.min(cropRect?.width ?? imageWidth, imageWidth - x),
  );
  const height = Math.max(
    1,
    Math.min(cropRect?.height ?? imageHeight, imageHeight - y),
  );

  return { x, y, width, height };
}

function getRotation(rotation: number) {
  const normalized = ((rotation % 360) + 360) % 360;
  if (normalized === 90 || normalized === 180 || normalized === 270) return normalized;
  return 0;
}

function drawTransformedImage(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement | HTMLCanvasElement,
  source: ReturnType<typeof getCropSource>,
  transform: Transform,
  adjustments: Adjustments,
  outputWidth: number,
  outputHeight: number,
) {
  ctx.save();
  ctx.translate(outputWidth / 2, outputHeight / 2);
  ctx.rotate((getRotation(transform.rotation) * Math.PI) / 180);
  ctx.scale(transform.flipX ? -1 : 1, transform.flipY ? -1 : 1);
  ctx.translate(-source.width / 2, -source.height / 2);
  ctx.filter = supportsCanvasFilters() ? getFilterString(adjustments) : "none";
  ctx.drawImage(
    image,
    source.x,
    source.y,
    source.width,
    source.height,
    0,
    0,
    source.width,
    source.height,
  );
  ctx.restore();
}

function drawOverlays(
  ctx: CanvasRenderingContext2D,
  options: RenderOptions,
  source: ReturnType<typeof getCropSource>,
  outputWidth: number,
  outputHeight: number,
) {
  const { transform } = options;
  ctx.save();
  ctx.translate(outputWidth / 2, outputHeight / 2);
  ctx.rotate((getRotation(transform.rotation) * Math.PI) / 180);
  ctx.scale(transform.flipX ? -1 : 1, transform.flipY ? -1 : 1);
  ctx.translate(-source.width / 2, -source.height / 2);
  ctx.translate(-source.x, -source.y);
  ctx.filter = "none";

  for (const path of options.drawingPaths) {
    if (path.points.length < 2) continue;
    ctx.beginPath();
    ctx.moveTo(path.points[0].x, path.points[0].y);
    for (const point of path.points.slice(1)) ctx.lineTo(point.x, point.y);
    ctx.strokeStyle = path.color;
    ctx.lineWidth = path.size;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.globalCompositeOperation =
      path.tool === "eraser" ? "destination-out" : "source-over";
    ctx.stroke();
  }
  ctx.globalCompositeOperation = "source-over";

  // Text metrics/rasterization can differ between attached and detached canvases
  // (notably WebKit's top baseline). Use the same detached layer in both paths.
  if (options.texts.length) {
    const layer = document.createElement("canvas");
    layer.width = ctx.canvas.width;
    layer.height = ctx.canvas.height;
    const textContext = layer.getContext("2d");
    if (!textContext) throw new Error("Could not get text canvas context");
    textContext.setTransform(ctx.getTransform());
    for (const text of options.texts) {
      textContext.font = getCanvasTextFont(text);
      textContext.fillStyle = text.color;
      textContext.textAlign = text.align;
      textContext.textBaseline = "top";
      text.text.split("\n").forEach((line, index) => {
        textContext.fillText(line, text.x, text.y + index * text.fontSize * 1.2);
      });
    }
    ctx.save();
    ctx.resetTransform();
    ctx.drawImage(layer, 0, 0);
    ctx.restore();
  }

  for (const shape of options.shapes) drawShape(ctx, shape);
  if (options.currentShape) drawShape(ctx, options.currentShape);

  ctx.restore();
}

export function renderCompositeToCanvas(
  canvas: HTMLCanvasElement,
  options: RenderOptions,
): RenderDimensions {
  const source = getCropSource(options.image, options.cropRect);
  const rotation = getRotation(options.transform.rotation);
  const baseWidth = rotation === 90 || rotation === 270 ? source.height : source.width;
  const baseHeight = rotation === 90 || rotation === 270 ? source.width : source.height;
  const scale = Math.max(0.1, options.scale ?? 1);

  canvas.width = Math.max(1, Math.round(baseWidth * scale));
  canvas.height = Math.max(1, Math.round(baseHeight * scale));

  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not get canvas context");

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.save();
  ctx.scale(scale, scale);
  drawTransformedImage(
    ctx,
    options.image,
    source,
    options.transform,
    options.adjustments,
    baseWidth,
    baseHeight,
  );
  ctx.restore();

  if (!supportsCanvasFilters()) applySoftwareCanvasFilters(ctx, options.adjustments, scale);
  applyPostProcessingEffects(ctx, options.adjustments);

  ctx.save();
  ctx.scale(scale, scale);
  drawOverlays(ctx, options, source, baseWidth, baseHeight);
  ctx.restore();

  return { width: canvas.width, height: canvas.height, scale };
}
