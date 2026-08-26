import type { Adjustments } from "./types";

/**
 * Applies effects that are not represented by CanvasRenderingContext2D.filter.
 * Keeping this pass shared prevents the preview and downloaded image from drifting.
 */
export function applyPostProcessingEffects(
  ctx: CanvasRenderingContext2D,
  adjustments: Adjustments,
) {
  const { width, height } = ctx.canvas;
  if (width === 0 || height === 0) return;

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);

  if (adjustments.vignette > 0) {
    const vignetteStrength = adjustments.vignette / 100;
    const centerX = width / 2;
    const centerY = height / 2;
    const radius = Math.max(width, height) * 0.7;
    const gradient = ctx.createRadialGradient(
      centerX,
      centerY,
      radius * (1 - vignetteStrength * 0.5),
      centerX,
      centerY,
      radius,
    );

    gradient.addColorStop(0, "rgba(0, 0, 0, 0)");
    gradient.addColorStop(1, `rgba(0, 0, 0, ${vignetteStrength * 0.8})`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
  }

  if (adjustments.sharpness > 0) {
    const sharpnessAmount = adjustments.sharpness / 100;
    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;
    const blurData = new Uint8ClampedArray(data);
    const kernel = 1 / 9;

    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const index = (y * width + x) * 4;
        for (let channel = 0; channel < 3; channel++) {
          let sum = 0;
          for (let kernelY = -1; kernelY <= 1; kernelY++) {
            for (let kernelX = -1; kernelX <= 1; kernelX++) {
              const neighborIndex =
                ((y + kernelY) * width + (x + kernelX)) * 4 + channel;
              sum += data[neighborIndex];
            }
          }
          blurData[index + channel] = sum * kernel;
        }
      }
    }

    const amount = sharpnessAmount * 2;
    for (let index = 0; index < data.length; index += 4) {
      for (let channel = 0; channel < 3; channel++) {
        const difference = data[index + channel] - blurData[index + channel];
        data[index + channel] = Math.min(
          255,
          Math.max(0, data[index + channel] + difference * amount),
        );
      }
    }

    ctx.putImageData(imageData, 0, 0);
  }

  ctx.restore();
}
