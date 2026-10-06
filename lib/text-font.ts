import type { TextOverlay } from "./types";

/** Shared font stack for text rendering and selection measurements. */
export function getCanvasTextFont(text: Pick<TextOverlay, "italic" | "bold" | "fontSize" | "fontFamily">) {
  return `${text.italic ? "italic " : ""}${text.bold ? "bold " : ""}${text.fontSize}px ${JSON.stringify(text.fontFamily)}, Arial, sans-serif`;
}
