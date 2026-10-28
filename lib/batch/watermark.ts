import type { BatchWatermarkSettings } from "./types.ts";

export function drawBatchWatermark(
  context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  width: number,
  height: number,
  settings: BatchWatermarkSettings,
  logo?: CanvasImageSource | null,
) {
  const opacity = Math.max(0.1, Math.min(1, settings.opacity));
  const scale = Math.max(5, Math.min(35, settings.scale)) / 100;
  const margin = Math.min(width, height) * 0.04;
  context.save();
  context.globalAlpha = opacity;
  if (logo) {
    const maxWidth = width * scale;
    const maxHeight = height * scale;
    const sourceWidth = "width" in logo ? Number(logo.width) : width;
    const sourceHeight = "height" in logo ? Number(logo.height) : height;
    const logoScale = Math.min(maxWidth / sourceWidth, maxHeight / sourceHeight);
    const logoWidth = sourceWidth * logoScale;
    const logoHeight = sourceHeight * logoScale;
    if (settings.tiled) {
      for (let y = margin; y + logoHeight <= height; y += logoHeight + margin * 2) {
        for (let x = margin; x + logoWidth <= width; x += logoWidth + margin * 2) context.drawImage(logo, x, y, logoWidth, logoHeight);
      }
    } else {
      const x = settings.position.endsWith("right") ? width - logoWidth - margin : settings.position === "center" ? (width - logoWidth) / 2 : margin;
      const y = settings.position.startsWith("bottom") ? height - logoHeight - margin : settings.position === "center" ? (height - logoHeight) / 2 : margin;
      context.drawImage(logo, x, y, logoWidth, logoHeight);
    }
  } else {
    const text = settings.text.trim().slice(0, 100);
    if (!text) throw new Error("Enter watermark text or choose a logo image.");
    const fontSize = Math.max(12, Math.round(Math.min(width, height) * scale));
    context.font = `600 ${fontSize}px system-ui, sans-serif`;
    context.fillStyle = settings.color;
    context.textAlign = settings.position.endsWith("right") ? "right" : settings.position.endsWith("left") ? "left" : "center";
    context.textBaseline = settings.position.startsWith("top") ? "top" : settings.position.startsWith("bottom") ? "bottom" : "middle";
    if (settings.tiled) {
      context.textAlign = "center";
      context.textBaseline = "middle";
      const stepX = Math.max(fontSize * 4, context.measureText(text).width + fontSize * 2);
      const stepY = fontSize * 3;
      for (let y = fontSize; y < height; y += stepY) {
        for (let x = fontSize; x < width; x += stepX) context.fillText(text, x, y, width - margin * 2);
      }
    } else {
      const x = context.textAlign === "right" ? width - margin : context.textAlign === "left" ? margin : width / 2;
      const y = context.textBaseline === "top" ? margin : context.textBaseline === "bottom" ? height - margin : height / 2;
      context.fillText(text, x, y, width - margin * 2);
    }
  }
  context.restore();
}
