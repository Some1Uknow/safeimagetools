import { FILTER_PRESETS } from "./filters";
import { DEFAULT_ADJUSTMENTS } from "./types";
import type { Adjustments, AspectRatio, Tool } from "./types";

export type ToolKind = "editor" | "directory" | "parent" | "task";
export type ToolOperation = "editor" | "crop" | "adjustment" | "filter" | "compression";

export interface ToolFaq {
  question: string;
  answer: string;
}

export interface ToolFamilyDefinition {
  id: string;
  label: string;
  parentSlug?: string;
}

export interface ToolDefinition {
  slug: string;
  aliases?: string[];
  kind: ToolKind;
  family: string;
  operation: ToolOperation;
  title: string;
  cardTitle: string;
  cardDescription: string;
  description: string;
  h1: string;
  intro: string;
  activeTool?: Tool;
  defaultState?: {
    aspectRatio?: AspectRatio;
    adjustments?: Partial<Adjustments>;
    filterId?: string;
  };
  focus?: {
    allowedTools?: Tool[];
    adjustmentKeys?: Array<keyof Adjustments>;
    hideTransform?: boolean;
    filterIds?: string[];
    allowedAspectRatios?: AspectRatio[];
    lockedAspectRatio?: AspectRatio;
  };
  relatedSlugs: string[];
  content: {
    whatItDoes: string;
    bestFor: string;
    privacy: string;
    steps: string[];
    limitations: string[];
    faqs: ToolFaq[];
  };
  indexable: boolean;
}

const allFilterIds = FILTER_PRESETS.map((filter) => filter.id);

const toolFamilyDefinitions = [
  { id: "editor", label: "Editor" },
  { id: "crop", label: "Crop", parentSlug: "crop-image" },
  { id: "adjustments", label: "Adjustments", parentSlug: "adjust-image" },
  { id: "filters", label: "Filters", parentSlug: "image-filters" },
  { id: "compression", label: "Compress", parentSlug: "compress-image" },
] satisfies readonly ToolFamilyDefinition[];

const toolDefinitions: ToolDefinition[] = [
  {
    slug: "editor",
    kind: "editor",
    family: "editor",
    operation: "editor",
    title: "Online Image Editor - Edit Images for Free",
    cardTitle: "Image Editor",
    cardDescription: "Edit, crop, filter, draw on, and add text to images.",
    description:
      "Edit images online for free. Crop, adjust, add filters, draw, add text, and download as PNG, JPG, or WebP.",
    h1: "Edit images online for free",
    intro:
      "Crop, adjust, filter, and annotate an image in one simple editor.",
    activeTool: "select",
    relatedSlugs: ["crop-image", "adjust-image", "image-filters"],
    content: {
      whatItDoes:
        "Open an image, make your edits, and download the finished file when it looks right.",
      bestFor:
        "Quick everyday edits when you need crop, adjustment, filter, text, and drawing tools in one place.",
      privacy:
        "Your image is processed in your browser and is not uploaded to our servers.",
      steps: [
        "Choose an image from your device.",
        "Use the editing controls to crop, adjust, filter, draw, or add text.",
        "Download the finished image as PNG, JPG, or WebP.",
      ],
      limitations: [
        "The editor is designed for browser-sized, everyday image work rather than layered PSD-style projects.",
        "The original image stays in the browser while the editing session is open; exporting downloads a new file.",
      ],
      faqs: [
        {
          question: "Do I need to upload my image?",
          answer:
            "No. Your image stays on your device while you edit it.",
        },
        {
          question: "Which formats can I export?",
          answer: "You can download the edited image as PNG, JPG, or WebP.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "compress-image",
    kind: "parent",
    family: "compression",
    operation: "compression",
    title: "Compress Image Online for Free",
    cardTitle: "Compress Image",
    cardDescription: "Reduce image file size or choose a target size in KB.",
    description:
      "Compress an image online or reduce it to a specific file size in KB. Keep the highest practical quality while processing the image in your browser.",
    h1: "Compress an image online",
    intro:
      "Reduce an image to a smaller file size or choose a specific KB limit.",
    activeTool: "compress",
    focus: { allowedTools: ["compress"] },
    relatedSlugs: ["editor", "crop-image", "adjust-image"],
    content: {
      whatItDoes:
        "Find the highest practical JPEG or WebP quality that stays at or below your selected file-size limit, then show the result before you download it.",
      bestFor:
        "Upload limits, forms, email attachments, websites, and smaller image storage or downloads.",
      privacy:
        "Image pixels stay in your browser while compression runs. The selected image is not uploaded to an iLoveIMG server.",
      steps: [
        "Select an image from your device.",
        "Choose a target in KB and an output format: JPEG or WebP.",
        "Compress the image, review the before-and-after size, and download it.",
      ],
      limitations: [
        "Exact target-size output is currently available for JPEG and WebP. PNG exact-target output is not claimed in this version.",
        "Very small limits can require reducing pixel dimensions, and lossy compression can reduce visual quality.",
      ],
      faqs: [
        {
          question: "How do I compress an image to 100 KB?",
          answer:
            "Select your image, choose the 100 KB preset, select JPEG or WebP, and compress it. The result will be at or below 100 KB when the target is achievable without making the image too small.",
        },
        {
          question: "Can I choose the exact file-size limit?",
          answer:
            "Yes. Choose 20 KB, 50 KB, 100 KB, or 200 KB, or enter a custom target of at least 5 KB. The downloaded result never exceeds the selected limit.",
        },
        {
          question: "Does compressing an image reduce quality?",
          answer:
            "JPEG and WebP compression can reduce visual quality. The compressor searches for the highest practical quality that stays within your chosen file-size limit.",
        },
        {
          question: "Does compression change image dimensions?",
          answer:
            "Dimensions stay the same whenever quality reduction alone can reach the target. If the limit is very small, the compressor may reduce dimensions and preserves the aspect ratio.",
        },
        {
          question: "Which output formats can I use?",
          answer:
            "V1 supports JPEG and WebP output. PNG files can be selected as input, but PNG exact-target output is not claimed. Transparent pixels become white in JPEG output.",
        },
        {
          question: "Is my image uploaded to a server?",
          answer:
            "No. The image is read, encoded, and previewed in your browser. Image pixels and file blobs are not sent to an iLoveIMG server.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "tools",
    kind: "directory",
    family: "directory",
    operation: "editor",
    title: "Free Online Image Tools",
    cardTitle: "Image Tools",
    cardDescription: "Browse the available image editing tools.",
    description:
      "Use free online image tools to crop, brighten, and filter pictures. Pick the edit you need or open the full image editor.",
    h1: "Free online image tools",
    intro:
      "Choose the image task you need and start editing for free.",
    relatedSlugs: ["editor", "crop-image", "adjust-image", "image-filters"],
    content: {
      whatItDoes:
        "Choose a tool for the exact image edit you want. Each tool opens with the right controls ready to use.",
      bestFor:
        "Anyone who wants to crop, brighten, or filter an image without opening every editing control.",
      privacy:
        "When you open a tool, your image stays on your device and is processed in your browser.",
      steps: [
        "Choose the image tool you need.",
        "Select an image from your device.",
        "Make the edit and download the result.",
      ],
      limitations: [
        "Only the image tools currently available in iLoveIMG are listed here.",
      ],
      faqs: [
        {
          question: "Are these image tools free?",
          answer:
            "Yes. You can use the listed tools online for free without creating an account.",
        },
      ],
    },
    indexable: false,
  },
  {
    slug: "crop-image",
    kind: "parent",
    family: "crop",
    operation: "crop",
    title: "Crop Image Online for Free",
    cardTitle: "Crop Image",
    cardDescription: "Crop an image freely or choose a fixed aspect ratio.",
    description:
      "Crop images online for free. Use free crop or choose a fixed aspect ratio, then download the result.",
    h1: "Crop an image online for free",
    intro:
      "Select the area you want to keep or choose a preset aspect ratio.",
    activeTool: "crop",
    defaultState: { aspectRatio: "free" },
    focus: {
      allowedTools: ["crop", "export"],
      allowedAspectRatios: ["free", "1:1", "4:3", "16:9", "3:2", "2:3", "9:16"],
    },
    relatedSlugs: ["crop-image-1x1", "editor", "adjust-image"],
    content: {
      whatItDoes:
        "Drag the crop frame over the part of the image you want to keep, then download the cropped result.",
      bestFor:
        "Removing unwanted edges or preparing an image for a profile picture, post, thumbnail, or fixed frame.",
      privacy:
        "The selected image stays in the browser while the crop frame and export are processed locally.",
      steps: [
        "Select an image from your device.",
        "Choose Free or an aspect ratio, then position the crop frame.",
        "Apply the crop and download the result as PNG, JPG, or WebP.",
      ],
      limitations: [
        "Cropping changes the image dimensions; it does not automatically add padding around the image.",
      ],
      faqs: [
        {
          question: "Can I crop to a square?",
          answer: "Yes. Choose 1:1 in the crop panel or use the dedicated Crop Image to 1:1 tool.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "adjust-image",
    kind: "parent",
    family: "adjustments",
    operation: "adjustment",
    title: "Adjust Image Online for Free",
    cardTitle: "Adjust Image",
    cardDescription: "Change brightness, contrast, color, and other image settings.",
    description:
      "Adjust image brightness, contrast, saturation, exposure, and color online for free, then download the edited image.",
    h1: "Adjust an image online for free",
    intro:
      "Fix light, color, and sharpness with simple controls.",
    activeTool: "adjustments",
    focus: {
      allowedTools: ["adjustments", "export"],
      adjustmentKeys: [
        "brightness",
        "contrast",
        "exposure",
        "highlights",
        "shadows",
        "saturation",
        "temperature",
        "tint",
        "vibrance",
        "hue",
        "sharpness",
        "blur",
        "vignette",
        "sepia",
        "grayscale",
        "invert",
      ],
    },
    relatedSlugs: ["brighten-image", "image-filters", "compress-image", "editor"],
    content: {
      whatItDoes:
        "Move the sliders to change how your image looks. The preview updates as you adjust each setting.",
      bestFor:
        "Brightening dark photos, fixing flat color, sharpening details, or making quick tonal changes.",
      privacy:
        "Your adjustments are processed in your browser, and the image is not uploaded to our servers.",
      steps: [
        "Select an image from your device.",
        "Move the controls until the preview looks right.",
        "Download the edited image as PNG, JPG, or WebP.",
      ],
      limitations: [
        "Some controls are visual approximations implemented with browser canvas filters rather than a full raw-photo development pipeline.",
      ],
      faqs: [
        {
          question: "What is the difference between brightness and exposure?",
          answer:
            "Brightness makes a direct overall lightness change, while exposure uses a stronger multiplier-style adjustment. Both can be previewed before export.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "image-filters",
    kind: "parent",
    family: "filters",
    operation: "filter",
    title: "Free Online Photo Filters",
    cardTitle: "Image Filters",
    cardDescription: "Apply photo filters such as sepia, grayscale, vintage, and vivid.",
    description:
      "Add free photo filters online, including sepia, grayscale, vintage, vivid, and cinematic looks. Preview a filter and download the image.",
    h1: "Add filters to an image online",
    intro:
      "Choose a free photo filter and preview it instantly.",
    activeTool: "filters",
    focus: { allowedTools: ["filters", "export"], filterIds: allFilterIds },
    relatedSlugs: ["sepia-filter", "adjust-image", "editor"],
    content: {
      whatItDoes:
        "Choose a filter to change the look of your image, compare the preview, and download the result you like.",
      bestFor:
        "Trying sepia, grayscale, vivid, vintage, cinematic, and other quick photo looks.",
      privacy:
        "Filter previews are generated locally in the browser from the image you choose.",
      steps: [
        "Select an image from your device.",
        "Choose a filter and check the preview.",
        "Download the filtered image as PNG, JPG, or WebP.",
      ],
      limitations: [
        "Filter names describe the intended look; they are not color-managed film emulations.",
      ],
      faqs: [
        {
          question: "Can I remove a filter after applying it?",
          answer: "Yes. Choose Original in the filter panel, or reload the image to start from its original state.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "crop-image-1x1",
    kind: "task",
    family: "crop",
    operation: "crop",
    title: "Crop Image to 1:1 Online",
    cardTitle: "Crop Image to 1:1",
    cardDescription: "Crop any image into a square 1:1 image.",
    description:
      "Crop an image to a square 1:1 ratio online for free. Move or resize the locked crop area and download a square JPG, PNG, or WebP.",
    h1: "Crop an image to 1:1 online",
    intro:
      "Make a square image with a locked 1:1 crop.",
    activeTool: "crop",
    defaultState: { aspectRatio: "1:1" },
    focus: {
      allowedTools: ["crop", "export"],
      allowedAspectRatios: ["1:1"],
      lockedAspectRatio: "1:1",
    },
    relatedSlugs: ["crop-image", "brighten-image", "editor"],
    content: {
      whatItDoes:
        "Move or resize the square crop area over the part of the image you want to keep, then download the result.",
      bestFor:
        "Profile pictures, avatars, thumbnails, and other square image placements that need a true 1:1 output.",
      privacy:
        "The square crop is calculated in the browser and the original file is not uploaded for processing.",
      steps: [
        "Select an image from your device.",
        "Move the square frame to choose the part of the image to keep.",
        "Apply the crop, then download the square image.",
      ],
      limitations: [
        "A square crop removes pixels outside the selected frame; it does not letterbox or pad the image.",
      ],
      faqs: [
        {
          question: "Will the output always be square?",
          answer: "Yes. The crop frame and exported canvas use the same 1:1 geometry.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "crop-image-16x9",
    kind: "task",
    family: "crop",
    operation: "crop",
    title: "Crop Image to 16:9 Online",
    cardTitle: "Crop Image to 16:9",
    cardDescription: "Create a wide 16:9 crop for video and landscape layouts.",
    description:
      "Crop an image to a wide 16:9 ratio online. Position the locked frame, preview the exact crop, and download the result for free.",
    h1: "Crop an image to 16:9",
    intro:
      "Make a wide image with a locked 16:9 crop.",
    activeTool: "crop",
    defaultState: { aspectRatio: "16:9" },
    focus: {
      allowedTools: ["crop", "export"],
      allowedAspectRatios: ["16:9"],
      lockedAspectRatio: "16:9",
    },
    relatedSlugs: ["crop-image", "crop-image-9x16", "crop-image-1x1"],
    content: {
      whatItDoes:
        "Your image opens with a locked 16:9 frame. Move or resize it to choose the wide area you want to keep.",
      bestFor:
        "Wide video frames, presentation visuals, thumbnails, and landscape image placements.",
      privacy:
        "The 16:9 crop is calculated locally in your browser, and the selected image is not uploaded.",
      steps: [
        "Select an image from your device.",
        "Position the locked 16:9 frame over the area you want to keep.",
        "Apply the crop and download the wide image.",
      ],
      limitations: [
        "A 16:9 crop removes anything outside the frame and does not add padding.",
      ],
      faqs: [
        {
          question: "What is a 16:9 crop useful for?",
          answer: "It is a common wide format for video frames, presentations, thumbnails, and landscape layouts.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "crop-image-9x16",
    kind: "task",
    family: "crop",
    operation: "crop",
    title: "Crop Image to 9:16 Online",
    cardTitle: "Crop Image to 9:16",
    cardDescription: "Crop an image into a tall 9:16 vertical frame.",
    description:
      "Make a vertical 9:16 crop online for free. Move the locked frame over the image and download the finished portrait result.",
    h1: "Crop an image vertically to 9:16",
    intro:
      "Create a tall image with a locked 9:16 crop.",
    activeTool: "crop",
    defaultState: { aspectRatio: "9:16" },
    focus: {
      allowedTools: ["crop", "export"],
      allowedAspectRatios: ["9:16"],
      lockedAspectRatio: "9:16",
    },
    relatedSlugs: ["crop-image", "crop-image-16x9", "editor"],
    content: {
      whatItDoes:
        "A locked 9:16 frame opens with your image so you can choose the exact vertical area to keep.",
      bestFor:
        "Vertical posts, phone-screen layouts, story graphics, and other tall image placements.",
      privacy:
        "Your vertical crop and export are processed in the browser without uploading the source image.",
      steps: [
        "Select an image from your device.",
        "Move or resize the locked 9:16 frame.",
        "Apply the crop and download the vertical image.",
      ],
      limitations: [
        "Wide source images may lose substantial content when cropped to a tall 9:16 frame.",
      ],
      faqs: [
        {
          question: "Is 9:16 always vertical?",
          answer: "Yes. This page locks the crop width and height to a tall 9:16 ratio.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "brighten-image",
    kind: "task",
    family: "adjustments",
    operation: "adjustment",
    title: "Brighten Image Online for Free",
    cardTitle: "Brighten Image",
    cardDescription: "Make a dark image lighter with one brightness control.",
    description:
      "Brighten a dark image online for free. Adjust the brightness, preview the result, and download the edited JPG, PNG, or WebP.",
    h1: "Brighten an image online",
    intro:
      "Make a dark photo lighter with one simple control.",
    activeTool: "adjustments",
    defaultState: { adjustments: { brightness: 28 } },
    focus: {
      allowedTools: ["adjustments", "export"],
      adjustmentKeys: ["brightness"],
      hideTransform: true,
    },
    relatedSlugs: ["adjust-image", "sepia-filter", "editor"],
    content: {
      whatItDoes:
        "Your image opens with a gentle brightness increase. Move the slider until the image looks right.",
      bestFor:
        "Making a dark or underexposed photo easier to see without changing every image setting.",
      privacy:
        "Brightness changes are processed in your browser, and the image is not uploaded to our servers.",
      steps: [
        "Select a dark or underexposed image from your device.",
        "Move Brightness until important details are visible without washing out the image.",
        "Download the brighter result as PNG, JPG, or WebP.",
      ],
      limitations: [
        "Brightness is an overall adjustment. If only highlights or shadows need work, use the broader Adjust Image tool.",
      ],
      faqs: [
        {
          question: "Can I make the image darker instead?",
          answer: "Yes. Move the Brightness control below zero, or open Adjust Image for more tonal controls.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "darken-image",
    kind: "task",
    family: "adjustments",
    operation: "adjustment",
    title: "Darken Image Online for Free",
    cardTitle: "Darken Image",
    cardDescription: "Reduce image brightness with one simple control.",
    description:
      "Darken an image online with one brightness slider. Preview the lower brightness and download the edited image for free.",
    h1: "Make an image darker online",
    intro:
      "Lower brightness without opening every adjustment.",
    activeTool: "adjustments",
    defaultState: { adjustments: { brightness: -28 } },
    focus: {
      allowedTools: ["adjustments", "export"],
      adjustmentKeys: ["brightness"],
      hideTransform: true,
    },
    relatedSlugs: ["brighten-image", "adjust-image", "editor"],
    content: {
      whatItDoes:
        "Your image starts with reduced brightness. Move the single slider to make the result lighter or darker.",
      bestFor:
        "Toning down an image that looks too bright or preparing a darker background for text.",
      privacy:
        "Brightness changes happen locally in your browser, and the image is not uploaded to our servers.",
      steps: [
        "Select an image from your device.",
        "Adjust Brightness until the image is as dark as you need.",
        "Download the darker image as PNG, JPG, or WebP.",
      ],
      limitations: [
        "Darkening the whole image can hide shadow detail; use Adjust Image when you need separate tonal controls.",
      ],
      faqs: [
        {
          question: "Can I undo the starting darkening?",
          answer: "Yes. Move Brightness back to zero or use Reset before downloading.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "grayscale-image",
    kind: "task",
    family: "filters",
    operation: "filter",
    title: "Make an Image Grayscale Online",
    cardTitle: "Grayscale Image",
    cardDescription: "Remove color and create a clean grayscale image.",
    description:
      "Turn an image grayscale online for free. Preview the color-free result in your browser and download it as PNG, JPG, or WebP.",
    h1: "Turn an image grayscale for free",
    intro:
      "Remove color with a simple grayscale filter.",
    activeTool: "filters",
    defaultState: { filterId: "grayscale" },
    focus: {
      allowedTools: ["filters", "export"],
      filterIds: ["grayscale"],
    },
    relatedSlugs: ["image-filters", "invert-image", "sepia-filter"],
    content: {
      whatItDoes:
        "The grayscale filter is selected when your image opens, removing color while keeping its light and dark detail.",
      bestFor:
        "Black-and-white graphics, neutral reference images, and simple color-free photo treatments.",
      privacy:
        "The grayscale preview and export are created locally in your browser without uploading the image.",
      steps: [
        "Select an image from your device.",
        "Review the grayscale preview.",
        "Download the color-free image as PNG, JPG, or WebP.",
      ],
      limitations: [
        "Grayscale removes color but does not automatically repair contrast or image detail.",
      ],
      faqs: [
        {
          question: "Does grayscale keep image detail?",
          answer: "Yes. It removes color while keeping the existing light and dark detail; contrast is not automatically changed.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "invert-image",
    kind: "task",
    family: "filters",
    operation: "filter",
    title: "Invert Image Colors Online for Free",
    cardTitle: "Invert Image",
    cardDescription: "Reverse every image color with an invert filter.",
    description:
      "Invert image colors online for free. Preview the reversed colors instantly and download the finished PNG, JPG, or WebP.",
    h1: "Invert the colors of an image",
    intro:
      "Reverse light, dark, and color values in one click.",
    activeTool: "filters",
    defaultState: { filterId: "invert" },
    focus: {
      allowedTools: ["filters", "export"],
      filterIds: ["invert"],
    },
    relatedSlugs: ["image-filters", "grayscale-image", "editor"],
    content: {
      whatItDoes:
        "The invert filter is selected when the image opens, reversing its color and brightness values.",
      bestFor:
        "Negative-style effects, reversed graphics, and checking how artwork looks with opposite colors.",
      privacy:
        "Color inversion is processed locally in the browser, and iLoveIMG does not store the image.",
      steps: [
        "Select an image from your device.",
        "Check the inverted-color preview.",
        "Download the result as PNG, JPG, or WebP.",
      ],
      limitations: [
        "Invert reverses all colors uniformly and does not selectively preserve skin tones or individual colors.",
      ],
      faqs: [
        {
          question: "What happens when colors are inverted?",
          answer: "Each color and brightness value is reversed, creating a photographic-negative style result.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "sepia-filter",
    kind: "task",
    family: "filters",
    operation: "filter",
    title: "Free Online Sepia Filter",
    cardTitle: "Sepia Filter",
    cardDescription: "Give an image a warm sepia tone.",
    description:
      "Add a sepia filter to an image online for free. Preview the warm brown tone and download the finished JPG, PNG, or WebP.",
    h1: "Add a sepia filter online",
    intro:
      "Give an image a warm, classic sepia look.",
    activeTool: "filters",
    defaultState: { filterId: "sepia" },
    focus: {
      allowedTools: ["filters", "export"],
      filterIds: ["sepia"],
    },
    relatedSlugs: ["image-filters", "brighten-image", "editor"],
    content: {
      whatItDoes:
        "The sepia filter is applied when your image opens. Preview the warm brown tone and download it when it looks right.",
      bestFor:
        "Giving portraits, landscapes, and old-photo-style images a warm, classic look.",
      privacy:
        "The sepia preview and export are created locally in the browser; iLoveIMG does not store the image.",
      steps: [
        "Select an image from your device.",
        "Check the sepia preview.",
        "Download the filtered image as PNG, JPG, or WebP.",
      ],
      limitations: [
        "Sepia is a preset look, not a restoration tool. It changes color and contrast but does not repair damaged detail.",
      ],
      faqs: [
        {
          question: "Can I use other filters too?",
          answer: "Yes. Open Image Filters Online to choose from the other available photo filters.",
        },
      ],
    },
    indexable: true,
  },
];

const supportedTools: Tool[] = [
  "select",
  "crop",
  "adjustments",
  "filters",
  "draw",
  "text",
  "shapes",
  "export",
  "compress",
];
const supportedAspectRatios: AspectRatio[] = [
  "free",
  "1:1",
  "16:9",
  "9:16",
  "4:3",
  "3:4",
  "3:2",
  "2:3",
];
const supportedAdjustmentKeys: Array<keyof Adjustments> = [
  "brightness",
  "contrast",
  "saturation",
  "exposure",
  "highlights",
  "shadows",
  "temperature",
  "tint",
  "vibrance",
  "sharpness",
  "blur",
  "vignette",
  "hue",
  "sepia",
  "grayscale",
  "invert",
];

function isSupported<T extends string>(value: string, values: readonly T[]): value is T {
  return values.includes(value as T);
}

/**
 * Keep the registry safe to use as both the editor's task configuration and
 * Astro's source of truth for static routes.
 */
export function validateToolDefinitions(definitions: readonly ToolDefinition[] = toolDefinitions): void {
  const errors: string[] = [];
  const routes = new Map<string, string>();
  const familyIds = new Set<string>();
  const familyParentSlugs = new Set<string>();

  for (const family of toolFamilyDefinitions) {
    if (familyIds.has(family.id)) {
      errors.push(`duplicate tool family "${family.id}"`);
    }
    familyIds.add(family.id);

    if (family.parentSlug && familyParentSlugs.has(family.parentSlug)) {
      errors.push(`duplicate family parent "${family.parentSlug}"`);
    }
    if (family.parentSlug) {
      familyParentSlugs.add(family.parentSlug);
    }
  }

  for (const tool of definitions) {
    const routeNames = [tool.slug, ...(tool.aliases ?? [])];
    for (const routeName of routeNames) {
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(routeName)) {
        errors.push(`${tool.slug}: invalid route name "${routeName}"`);
      }
      const owner = routes.get(routeName);
      if (owner) {
        errors.push(`duplicate route "${routeName}" used by ${owner} and ${tool.slug}`);
      } else {
        routes.set(routeName, tool.slug);
      }
    }

    if (
      !tool.title.trim() ||
      !tool.cardTitle.trim() ||
      !tool.cardDescription.trim() ||
      !tool.h1.trim() ||
      !tool.description.trim() ||
      !tool.intro.trim()
    ) {
      errors.push(`${tool.slug}: title, cardTitle, cardDescription, h1, description, and intro are required`);
    }
    if (!tool.content.whatItDoes.trim() || !tool.content.bestFor.trim() || !tool.content.privacy.trim()) {
      errors.push(`${tool.slug}: whatItDoes, bestFor, and privacy content are required`);
    }
    if (tool.content.steps.length < 3) {
      errors.push(`${tool.slug}: at least three how-to steps are required`);
    }
    if (tool.content.limitations.length === 0 || tool.content.faqs.length === 0) {
      errors.push(`${tool.slug}: limitations and FAQs are required`);
    }
    if (!isSupported(tool.operation, ["editor", "crop", "adjustment", "filter", "compression"] as const)) {
      errors.push(`${tool.slug}: unsupported operation "${tool.operation}"`);
    }
    if (tool.indexable && tool.kind !== "directory" && !familyIds.has(tool.family)) {
      errors.push(`${tool.slug}: family "${tool.family}" is not registered`);
    }
    if (tool.activeTool && !isSupported(tool.activeTool, supportedTools)) {
      errors.push(`${tool.slug}: unsupported active tool "${tool.activeTool}"`);
    }

    for (const relatedSlug of tool.relatedSlugs) {
      if (relatedSlug === tool.slug) {
        errors.push(`${tool.slug}: relatedSlugs cannot contain the page itself`);
      }
      if (!definitions.some((candidate) => candidate.slug === relatedSlug)) {
        errors.push(`${tool.slug}: related tool "${relatedSlug}" does not exist`);
      }
    }

    const focus = tool.focus;
    for (const focusedTool of focus?.allowedTools ?? []) {
      if (!isSupported(focusedTool, supportedTools)) {
        errors.push(`${tool.slug}: unsupported focus tool "${focusedTool}"`);
      }
    }
    for (const adjustmentKey of focus?.adjustmentKeys ?? []) {
      if (!isSupported(adjustmentKey, supportedAdjustmentKeys)) {
        errors.push(`${tool.slug}: unsupported adjustment key "${adjustmentKey}"`);
      }
    }
    for (const aspectRatio of [
      ...(focus?.allowedAspectRatios ?? []),
      ...(focus?.lockedAspectRatio ? [focus.lockedAspectRatio] : []),
      ...(tool.defaultState?.aspectRatio ? [tool.defaultState.aspectRatio] : []),
    ]) {
      if (!isSupported(aspectRatio, supportedAspectRatios)) {
        errors.push(`${tool.slug}: unsupported aspect ratio "${aspectRatio}"`);
      }
    }
    for (const filterId of [
      ...(focus?.filterIds ?? []),
      ...(tool.defaultState?.filterId ? [tool.defaultState.filterId] : []),
    ]) {
      if (!allFilterIds.includes(filterId)) {
        errors.push(`${tool.slug}: unknown filter "${filterId}"`);
      }
    }
    if (
      focus?.lockedAspectRatio &&
      !focus.allowedAspectRatios?.includes(focus.lockedAspectRatio)
    ) {
      errors.push(`${tool.slug}: lockedAspectRatio must be listed in allowedAspectRatios`);
    }
    if (tool.defaultState?.filterId && focus?.filterIds && !focus.filterIds.includes(tool.defaultState.filterId)) {
      errors.push(`${tool.slug}: default filter must be allowed by the focused page`);
    }
    if (tool.kind === "task" && !tool.activeTool) {
      errors.push(`${tool.slug}: task pages must declare an activeTool`);
    }
  }

  for (const family of toolFamilyDefinitions) {
    const familyTools = definitions.filter(
      (tool) => tool.indexable && tool.kind !== "directory" && tool.family === family.id,
    );
    if (familyTools.length === 0) {
      errors.push(`${family.id}: category has no indexable catalogue tools`);
    }

    if (!family.parentSlug) continue;

    const familyParents = definitions.filter(
      (tool) => tool.kind === "parent" && tool.family === family.id,
    );
    const configuredParent = definitions.find((tool) => tool.slug === family.parentSlug);

    if (!configuredParent) {
      errors.push(`${family.id}: family parent "${family.parentSlug}" does not exist`);
      continue;
    }
    if (configuredParent.kind !== "parent" || configuredParent.family !== family.id) {
      errors.push(
        `${family.id}: family parent "${family.parentSlug}" must be a parent tool in the same family`,
      );
    }
    if (familyParents.length !== 1) {
      errors.push(`${family.id}: expected exactly one parent tool, found ${familyParents.length}`);
    }
  }

  if (errors.length > 0) {
    throw new Error(`Invalid tool registry:\n- ${errors.join("\n- ")}`);
  }
}

validateToolDefinitions();

const toolsBySlug = new Map(toolDefinitions.map((tool) => [tool.slug, tool]));
const familiesById = new Map(toolFamilyDefinitions.map((family) => [family.id, family]));

export function getToolFamilyDefinitions(): readonly ToolFamilyDefinition[] {
  return toolFamilyDefinitions;
}

export function getToolFamilyDefinition(familyId: string): ToolFamilyDefinition | undefined {
  return familiesById.get(familyId);
}

export function getToolDefinition(slug: string): ToolDefinition | undefined {
  return toolsBySlug.get(slug);
}

export function getIndexableToolDefinitions(): ToolDefinition[] {
  return toolDefinitions.filter((tool) => tool.indexable);
}

export function getCatalogueToolDefinitions(): ToolDefinition[] {
  return toolDefinitions.filter((tool) => tool.indexable && tool.kind !== "directory");
}

export function getTaskInitialState(tool?: ToolDefinition) {
  return {
    activeTool: tool?.activeTool ?? "select",
    aspectRatio: tool?.defaultState?.aspectRatio ?? "free",
    adjustments: {
      ...DEFAULT_ADJUSTMENTS,
      ...(tool?.defaultState?.adjustments ?? {}),
    },
    activeFilter: tool?.defaultState?.filterId ?? null,
  } as const;
}
