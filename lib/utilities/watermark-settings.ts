import type { BatchWatermarkSettings } from "../batch/types";
import type { UtilitySettings } from "./types";

const positions = new Set<BatchWatermarkSettings["position"]>([
  "top-left", "top-right", "center", "bottom-left", "bottom-right",
]);

export function toBatchWatermarkSettings(settings: UtilitySettings, logoSelected: boolean): BatchWatermarkSettings {
  const rawPosition = String(settings.position ?? "bottom-right") as BatchWatermarkSettings["position"];
  const opacity = Number(settings.opacity ?? 0.65);
  const scale = Number(settings.scale ?? 10);
  return {
    task: "watermark",
    text: String(settings.text ?? "").trim(),
    color: String(settings.color ?? "#ffffff"),
    opacity: Number.isFinite(opacity) ? Math.max(0.1, Math.min(1, opacity)) : 0.65,
    scale: Number.isFinite(scale) ? Math.max(5, Math.min(35, scale)) : 10,
    position: positions.has(rawPosition) ? rawPosition : "bottom-right",
    tiled: settings.tiled === true,
    logoSelected,
  };
}
