export type GuideCategory = "Size & framing" | "File formats" | "Photo edits";

export const guideCovers: Record<string, { image: string; category: GuideCategory }> = {
  "how-to-flip-an-image": { image: "flip", category: "Photo edits" },
  "how-to-resize-an-image-on-iphone": { image: "iphone", category: "Size & framing" },
  "how-to-convert-png-to-jpg": { image: "png-jpg", category: "File formats" },
  "how-to-save-webp-as-jpg": { image: "webp-jpg", category: "File formats" },
  "how-to-invert-image-colors-on-iphone": { image: "invert", category: "Photo edits" },
  "how-to-brighten-a-dark-photo": { image: "brighten", category: "Photo edits" },
  "how-to-convert-webp-to-png": { image: "webp-png", category: "File formats" },
  "how-to-convert-jpg-to-png": { image: "jpg-png", category: "File formats" },
  "how-to-make-a-photo-square-without-cropping": { image: "square", category: "Size & framing" },
  "jpg-png-webp": { image: "formats", category: "File formats" },
  "how-to-adjust-photo-light-and-contrast": { image: "contrast", category: "Photo edits" },
  "grayscale-vs-sepia": { image: "grayscale", category: "Photo edits" },
  "how-to-rotate-an-image": { image: "rotate", category: "Photo edits" },
  "image-aspect-ratios": { image: "ratios", category: "Size & framing" },
  "crop-vs-resize": { image: "crop", category: "Size & framing" },
  "how-to-make-passport-size-photo": { image: "passport", category: "Size & framing" },
  "how-to-resize-photo-for-a-form": { image: "form", category: "Size & framing" },
};
