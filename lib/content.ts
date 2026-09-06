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
  "Free online image tools to crop, brighten, adjust, filter, and edit pictures directly in your browser. No account required, with local image processing.";

export const homepageFaqs: ToolFaq[] = [
  {
    question: "Are these image tools free?",
    answer:
      "Yes. The current iLoveIMG image tools are free to use, and you do not need to create an account to start editing.",
  },
  {
    question: "Do I need to create an account?",
    answer:
      "No. You can open a tool, choose an image from your device, make the edit, and download the result without signing in.",
  },
  {
    question: "Are my images uploaded to a server for editing?",
    answer:
      "No. The image you select is processed locally in your browser for editing; iLoveIMG does not require sending the image file to an iLoveIMG image-processing server.",
  },
  {
    question: "Which image formats can I download?",
    answer:
      "You can export supported edits as PNG, JPG, or WebP files.",
  },
  {
    question: "Can I use iLoveIMG on my phone?",
    answer:
      "Yes. The tools are designed for modern desktop and mobile browsers. Very large images can still depend on the memory and capabilities available in your browser and device.",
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
      "iLoveIMG provides focused tools for common image jobs such as cropping, brightening, darkening, adjusting color and light, applying photo filters, and editing an image with several controls in one place.",
      "If you already know the exact task, open the dedicated tool so the relevant controls are ready immediately. If you need several edits, use the full image editor and export the finished result as PNG, JPG, or WebP.",
    ],
  },
  {
    heading: "Your image stays on your device",
    paragraphs: [
      "When you choose an image, the editor reads and processes that image locally in your browser. iLoveIMG does not require uploading the selected image to an iLoveIMG image-processing server to crop, adjust, filter, preview, or export it.",
      "Normal website requests and limited product analytics, when configured, are separate from image processing. The analytics implementation does not send image files or image contents as event properties.",
    ],
  },
];
