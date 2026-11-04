import type { UtilitySettings, UtilityToolId } from "./types";

export interface UtilityWorkspaceConfig {
  acceptedFiles: string;
  uploadLabel: string;
  uploadHint: string;
  multiple: boolean;
  minFiles?: number;
  maxFiles: number;
  defaults: UtilitySettings;
}

const stillImages = ".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp";
const convertibleImages = `${stillImages},.avif,image/avif`;
const base64Images = `${convertibleImages},.gif,image/gif`;

/** Per-task upload rules and defaults. Processing and task-specific controls live in their own modules. */
export const utilityWorkspaceConfig: Record<UtilityToolId, UtilityWorkspaceConfig> = {
  "bulk-crop": {
    acceptedFiles: stillImages,
    uploadLabel: "Choose images to crop",
    uploadHint: "JPG, PNG, or WebP · first 5 ordinary images are free; additional files follow the existing credit policy · up to 32 MB and 24 MP per image",
    multiple: true,
    maxFiles: 100,
    defaults: { x: 10, y: 10, width: 80, height: 80 },
  },
  "image-to-avif": {
    acceptedFiles: convertibleImages,
    uploadLabel: "Choose an image",
    uploadHint: "JPG, PNG, WebP, or AVIF · 1 image · up to 25 MB and 24 MP",
    multiple: false,
    maxFiles: 1,
    defaults: {},
  },
  "blur-face": {
    acceptedFiles: stillImages,
    uploadLabel: "Choose an image",
    uploadHint: "Still JPG, PNG, or WebP · 1 image · up to 25 MB and 24 MP",
    multiple: false,
    maxFiles: 1,
    defaults: { mode: "pixelate", x: 25, y: 20, width: 30, height: 35, strength: 12 },
  },
  "resize-pixels-kb": {
    acceptedFiles: stillImages,
    uploadLabel: "Choose an image",
    uploadHint: "Still JPG, PNG, or WebP · 1 image · up to 25 MB and 24 MP",
    multiple: false,
    maxFiles: 1,
    defaults: { width: 600, height: 600, minKb: 1, maxKb: 500 },
  },
  "signature-resizer": {
    acceptedFiles: stillImages,
    uploadLabel: "Choose an image",
    uploadHint: "Still JPG, PNG, or WebP · 1 image · up to 25 MB and 24 MP",
    multiple: false,
    maxFiles: 1,
    defaults: { targetKb: 20 },
  },
  "combine-images": {
    acceptedFiles: stillImages,
    uploadLabel: "Choose two images to combine",
    uploadHint: "Two still JPG, PNG, or WebP images · up to 25 MB and 24 MP each",
    multiple: false,
    maxFiles: 2,
    defaults: { layout: "side-by-side", outputFormat: "auto", backgroundMode: "transparent", background: "#ffffff" },
  },
  "resize-cm-mm": {
    acceptedFiles: stillImages,
    uploadLabel: "Choose an image",
    uploadHint: "Still JPG, PNG, or WebP · 1 image · up to 25 MB and 24 MP",
    multiple: false,
    maxFiles: 1,
    defaults: { units: "cm", width: 10, height: 15, dpi: 300, fit: "contain" },
  },
  "circle-crop": {
    acceptedFiles: stillImages,
    uploadLabel: "Choose an image",
    uploadHint: "Still JPG, PNG, or WebP · 1 image · up to 25 MB and 24 MP",
    multiple: false,
    maxFiles: 1,
    defaults: { centerX: 50, centerY: 50, diameter: 100, zoom: 1 },
  },
  "photo-collage": {
    acceptedFiles: stillImages,
    uploadLabel: "Choose images",
    uploadHint: "Still JPG, PNG, or WebP · 2–9 images · up to 25 MB and 24 MP each",
    multiple: true,
    minFiles: 2,
    maxFiles: 9,
    defaults: { template: "grid", fit: "crop", outputFormat: "auto", backgroundMode: "solid", background: "#ffffff" },
  },
  "watermark-image": {
    acceptedFiles: stillImages,
    uploadLabel: "Choose an image to watermark",
    uploadHint: "Still JPG, PNG, or WebP · 1 image · up to 25 MB and 24 MP",
    multiple: false,
    maxFiles: 1,
    defaults: { text: "", position: "bottom-right", color: "#ffffff", opacity: 0.65, scale: 10, tiled: false },
  },
  "bulk-watermark": {
    acceptedFiles: stillImages,
    uploadLabel: "Choose images to watermark",
    uploadHint: "JPG, PNG, or WebP · first 5 ordinary images are free; additional files follow the existing credit policy · up to 32 MB and 24 MP per image",
    multiple: true,
    maxFiles: 100,
    defaults: { text: "", opacity: 0.45, tiled: false, color: "#ffffff" },
  },
  "image-to-pdf": {
    acceptedFiles: convertibleImages,
    uploadLabel: "Choose images in page order",
    uploadHint: "Still JPG, PNG, WebP, or AVIF · 1–30 images · 25 MB each, 100 MB total, 48 MP total",
    multiple: true,
    maxFiles: 30,
    defaults: { pageSize: "a4", fit: "contain" },
  },
  "jpg-to-pdf": {
    acceptedFiles: ".jpg,.jpeg,image/jpeg",
    uploadLabel: "Choose JPG images in page order",
    uploadHint: "Still JPG images · 1–30 images · 25 MB each, 100 MB total, 48 MP total",
    multiple: true,
    maxFiles: 30,
    defaults: { pageSize: "a4", fit: "contain" },
  },
  "png-to-pdf": {
    acceptedFiles: ".png,image/png",
    uploadLabel: "Choose PNG images in page order",
    uploadHint: "Still PNG images · 1–30 images · 25 MB each, 100 MB total, 48 MP total",
    multiple: true,
    maxFiles: 30,
    defaults: { pageSize: "a4", fit: "contain" },
  },
  "pdf-to-image": {
    acceptedFiles: ".pdf,application/pdf",
    uploadLabel: "Choose a PDF",
    uploadHint: "One PDF · up to 30 MB and 30 pages · 24 MP total rendered output",
    multiple: false,
    maxFiles: 1,
    defaults: { scale: 1.5, format: "jpeg" },
  },
  "pdf-to-jpg": {
    acceptedFiles: ".pdf,application/pdf",
    uploadLabel: "Choose a PDF",
    uploadHint: "One PDF · up to 30 MB and 30 pages · JPG output · 24 MP total rendered output",
    multiple: false,
    maxFiles: 1,
    defaults: { scale: 1.5, format: "jpeg" },
  },
  "pdf-to-png": {
    acceptedFiles: ".pdf,application/pdf",
    uploadLabel: "Choose a PDF",
    uploadHint: "One PDF · up to 30 MB and 30 pages · PNG output · 24 MP total rendered output",
    multiple: false,
    maxFiles: 1,
    defaults: { scale: 1.5, format: "png" },
  },
  "favicon-generator": {
    acceptedFiles: stillImages,
    uploadLabel: "Choose an image",
    uploadHint: "JPG, PNG, or WebP · 1 image · up to 25 MB and 24 MP",
    multiple: false,
    maxFiles: 1,
    defaults: { padding: 12 },
  },
  "og-image-generator": {
    acceptedFiles: convertibleImages,
    uploadLabel: "Choose an optional background image",
    uploadHint: "Title and optional JPG, PNG, WebP, or AVIF background · up to 25 MB and 24 MP",
    multiple: false,
    maxFiles: 1,
    defaults: { title: "A clear title for your page", subtitle: "", background: "#253746" },
  },
  "image-to-base64": {
    acceptedFiles: base64Images,
    uploadLabel: "Choose an image",
    uploadHint: "JPG, PNG, WebP, AVIF, or GIF · 1 image · up to 10 MB",
    multiple: false,
    maxFiles: 1,
    defaults: {},
  },
  "gif-maker": {
    acceptedFiles: stillImages,
    uploadLabel: "Choose images",
    uploadHint: "Still JPG, PNG, or WebP · 2–60 frames · up to 25 MB each and 12 MP of total animation work",
    multiple: true,
    minFiles: 2,
    maxFiles: 60,
    defaults: { delay: 250, colors: 128, width: 320, height: 320, loop: "infinite" },
  },
  "video-to-gif": {
    acceptedFiles: "video/mp4,video/webm,.mp4,.webm",
    uploadLabel: "Choose an MP4 or WebM video",
    uploadHint: "One MP4 or WebM video · up to 100 MB · clip up to 10 seconds, 60 frames, and 12 MP of work",
    multiple: false,
    maxFiles: 1,
    defaults: { start: 0, end: 5, fps: 8, width: 320, colors: 128 },
  },
  "compress-gif": {
    acceptedFiles: "image/gif,.gif",
    uploadLabel: "Choose an animated GIF",
    uploadHint: "One GIF · up to 8 MB, 120 frames, and a 4 MP canvas · 12 MP decoded-work limit",
    multiple: false,
    maxFiles: 1,
    defaults: { colors: 256, scale: 1 },
  },
};
