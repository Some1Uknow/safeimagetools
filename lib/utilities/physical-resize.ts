import type { UtilitySettings } from "./types";

export function getPhysicalResizeSize(settings: UtilitySettings) {
  const units = settings.units ?? "cm";
  const dpi = Math.round(Number(settings.dpi ?? 300));
  if (!Number.isFinite(dpi) || dpi < 72 || dpi > 1200) {
    return { error: "Choose a resolution from 72 to 1,200 DPI." } as const;
  }
  if (units !== "cm" && units !== "mm") {
    return { error: "Choose centimeters or millimeters for the print size." } as const;
  }

  const widthValue = Number(settings.width ?? 10);
  const heightValue = Number(settings.height ?? 7.5);
  const scale = units === "mm" ? 10 : 1;
  const widthCm = widthValue / scale;
  const heightCm = heightValue / scale;
  if (!Number.isFinite(widthCm) || !Number.isFinite(heightCm) || widthCm <= 0 || heightCm <= 0 || widthCm > 100 || heightCm > 100) {
    return { error: "Enter print dimensions greater than 0 and no larger than 100 cm." } as const;
  }

  const width = Math.round((widthCm / 2.54) * dpi);
  const height = Math.round((heightCm / 2.54) * dpi);
  if (width < 1 || height < 1) {
    return { error: "These settings produce less than one pixel on a side. Increase the size or DPI." } as const;
  }
  if (width * height > 24_000_000) {
    return { error: "Those print dimensions create an image over 24 megapixels. Lower the size or DPI." } as const;
  }
  if (width > 16_384 || height > 16_384) {
    return { error: "The output exceeds the browser canvas limit of 16,384 pixels per side. Lower the size or DPI." } as const;
  }
  return { units, widthValue, heightValue, width, height, dpi } as const;
}
