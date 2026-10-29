import type { ToolFaq } from "./tools";

export interface ContentTable {
  headers: string[];
  rows: string[][];
}

export interface ContentSection {
  heading: string;
  paragraphs?: string[];
  links?: Array<{ href: string; label: string }>;
  bullets?: string[];
  table?: ContentTable;
}

export const homepageDescription =
  "Free online image tools for cropping, resizing, converting, and editing photos. Most edits run on your device. Try free background removal and blur previews.";

export const homepageFaqs: ToolFaq[] = [
  {
    question: "Are these image tools free?",
    answer:
      "Ordinary image edits and resized AI previews are free, and you can start without an account. Original-size AI downloads require sign-in and one available credit from a pack or Premium subscription.",
  },
  {
    question: "Do I need to create an account?",
    answer:
      "You can use ordinary edits, single-image HEIC conversion, and AI preview downloads without signing in. Credit-based batch items and original-size AI downloads require an account and available credits.",
  },
  {
    question: "Are my images uploaded to a server for editing?",
    answer:
      "Most edits run in your browser without uploading your image. Background removal and blur upload your photo for server-side AI processing. Their job files have a 24-hour retention policy.",
  },
  {
    question: "Which image formats can I download?",
    answer:
      "You can export supported edits as PNG, JPG, or WebP files.",
  },
  {
    question: "Can I use SafeImageTools on my phone?",
    answer:
      "Yes. The tools are designed for modern desktop and mobile browsers. Very large images may exceed your device’s memory or your browser’s limits.",
  },
  {
    question: "Should I use the full image editor or an individual tool?",
    answer:
      "Use an individual tool when you already know the one job you need, such as cropping to 16:9 or brightening an image. Use the full editor when you want to make several supported edits in one session.",
  },
];

export const homepageSections: ContentSection[] = [
  {
    heading: "Free image editing directly in your browser",
    paragraphs: [
      "Crop an image, change its light and color, or apply a photo filter. The full editor lets you make several changes in one place.",
      "If you already know the exact task, open the dedicated tool so the controls you need are ready. If you need several edits, use the full image editor and export the finished result as PNG, JPG, or WebP.",
    ],
  },
  {
    heading: "Most edits stay on your device",
    paragraphs: [
      "The ordinary editor reads and processes your image in your browser. Cropping, adjustments, filters, and exports do not upload it. Background removal and blur use secure server processing instead.",
      "Normal website requests and limited product analytics, when configured, are separate from image processing. Analytics events do not include your image files or their contents.",
    ],
  },
];
