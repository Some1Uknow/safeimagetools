import { FILTER_PRESETS } from "./filters";
import { DEFAULT_ADJUSTMENTS } from "./types";
import type { Adjustments, AspectRatio, Tool } from "./types";

export type ToolKind = "editor" | "directory" | "parent" | "task";
export type ToolOperation = "editor" | "crop" | "adjustment" | "filter";

export interface ToolFaq {
  question: string;
  answer: string;
}

export interface ToolDefinition {
  slug: string;
  aliases?: string[];
  kind: ToolKind;
  family: string;
  operation: ToolOperation;
  title: string;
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

const toolDefinitions: ToolDefinition[] = [
  {
    slug: "editor",
    kind: "editor",
    family: "editor",
    operation: "editor",
    title: "Online Image Editor",
    description:
      "Edit an image in your browser with adjustments, filters, crop, drawing, text, and export tools.",
    h1: "Edit an image in your browser",
    intro:
      "Crop, adjust, filter, annotate, and export in one workspace.",
    activeTool: "select",
    relatedSlugs: ["tools", "crop-image", "adjust-image", "image-filters"],
    content: {
      whatItDoes:
        "FastEdit brings common image-editing tasks into one browser workspace. Open a local file, make the change, then export the result when it looks right.",
      bestFor:
        "People who want a general browser editor for everyday image changes, annotations, and exports.",
      privacy:
        "Your image is read and processed in your browser. FastEdit does not need an image-upload endpoint for these edits.",
      steps: [
        "Choose an image from your device.",
        "Use the focused panels to crop, adjust, filter, annotate, or transform it.",
        "Open Export when you are ready and download the format you need.",
      ],
      limitations: [
        "The editor is designed for browser-sized, everyday image work rather than layered PSD-style projects.",
        "The original image stays in the browser while the editing session is open; exporting downloads a new file.",
      ],
      faqs: [
        {
          question: "Do I need to upload my image?",
          answer:
            "No. FastEdit reads the image in your browser. The editor does not need an image-upload endpoint to apply these operations.",
        },
        {
          question: "Which formats can I export?",
          answer: "You can export PNG, JPEG, or WebP from the shared export panel.",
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
    description:
      "Browse FastEdit's browser-based crop, brightness, filter, and image-editing tools.",
    h1: "Free online image tools",
    intro:
      "Choose one clear image job or open the full editor.",
    relatedSlugs: ["editor", "crop-image", "adjust-image", "image-filters"],
    content: {
      whatItDoes:
        "The directory groups task-specific entry points around the same client-side editor engine. Pick a direct task when you already know what you want to do.",
      bestFor:
        "Visitors who know the image job they need and want a direct starting point instead of a full editing workspace.",
      privacy:
        "The directory is static. When you open a tool, the image-processing session remains in your browser.",
      steps: [
        "Select the task that matches your image job.",
        "Load an image locally to understand the workflow.",
        "Make the edit and export the result from the focused workspace.",
      ],
      limitations: [
        "The directory currently covers the first validated tool cohort; additional pages should be added only when they represent a distinct workflow.",
      ],
      faqs: [
        {
          question: "Are these separate editors?",
          answer:
            "No. The pages are different task entry points over a shared editing engine and shared export path.",
        },
      ],
    },
    indexable: true,
  },
  {
    slug: "crop-image",
    kind: "parent",
    family: "crop",
    operation: "crop",
    title: "Crop Image Online",
    description:
      "Crop an image online with freeform or preset aspect-ratio controls in your browser.",
    h1: "Crop an image online",
    intro:
      "Crop to a chosen aspect ratio.",
    activeTool: "crop",
    defaultState: { aspectRatio: "free" },
    focus: {
      allowedTools: ["crop", "export"],
      allowedAspectRatios: ["free", "1:1", "4:3", "16:9", "3:2", "2:3", "9:16"],
    },
    relatedSlugs: ["crop-image-1x1", "editor", "adjust-image"],
    content: {
      whatItDoes:
        "Crop Image gives you a visible crop frame with optional aspect-ratio constraints. The crop is applied in the browser before export.",
      bestFor:
        "Preparing images for a chosen frame, profile image, social post, or any output where the dimensions need to change.",
      privacy:
        "The selected image stays in the browser while the crop frame and export are processed locally.",
      steps: [
        "Load an image from your device.",
        "Choose Free or an aspect ratio, then position the crop frame.",
        "Apply the crop and export the result as PNG, JPEG, or WebP.",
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
    title: "Adjust Image Online",
    description:
      "Adjust brightness, contrast, saturation, exposure, and other image settings online.",
    h1: "Adjust an image online",
    intro:
      "Tune light and color with direct controls.",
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
    relatedSlugs: ["brighten-image", "image-filters", "editor"],
    content: {
      whatItDoes:
        "Adjust Image exposes the editor's continuous controls for light, color, and finishing changes. Values update the preview as you work.",
      bestFor:
        "Making controlled changes to brightness, contrast, color, exposure, and other visual settings without opening a larger desktop editor.",
      privacy:
        "Adjustment previews and exports use browser Canvas APIs; the image is not sent to a FastEdit processing server.",
      steps: [
        "Load an image locally.",
        "Move a control until the preview matches the result you want.",
        "Export the edited image in your preferred format.",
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
    title: "Image Filters Online",
    description:
      "Apply photo filters such as sepia, vintage, grayscale, vivid, and cinematic in your browser.",
    h1: "Apply an image filter online",
    intro:
      "Try a filter and compare the result.",
    activeTool: "filters",
    focus: { allowedTools: ["filters", "export"], filterIds: allFilterIds },
    relatedSlugs: ["sepia-filter", "adjust-image", "editor"],
    content: {
      whatItDoes:
        "Image Filters presents the shared preset library as a visual grid. Each preset maps to a defined set of browser-side image adjustments.",
      bestFor:
        "Comparing quick visual treatments such as sepia, grayscale, vivid, vintage, or cinematic looks before exporting.",
      privacy:
        "Filter previews are generated locally in the browser from the image you choose.",
      steps: [
        "Load an image from your device.",
        "Select a filter and inspect the updated preview.",
        "Export the result when the look is right.",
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
    title: "Crop Image to 1:1",
    description:
      "Crop an image to a square 1:1 aspect ratio online, directly in your browser.",
    h1: "Crop an image to 1:1",
    intro:
      "Crop any image into a perfect square.",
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
        "This focused crop workflow opens with a centered square selection. The 1:1 constraint stays locked while you reposition or resize the crop.",
      bestFor:
        "Profile pictures, avatars, thumbnails, and other square image placements that need a true 1:1 output.",
      privacy:
        "The square crop is calculated in the browser and the original file is not uploaded for processing.",
      steps: [
        "Load an image from your device.",
        "Move the square frame to choose the part of the image to keep.",
        "Apply the crop, then export the square image.",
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
    slug: "brighten-image",
    kind: "task",
    family: "adjustments",
    operation: "adjustment",
    title: "Brighten Image Online",
    description:
      "Brighten a dark image online with a focused brightness control that runs in your browser.",
    h1: "Brighten an image online",
    intro:
      "Brighten a photo with one simple control.",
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
        "Brighten Image opens the continuous brightness adjustment with a modest lift already applied, so the effect is visible as soon as an image loads.",
      bestFor:
        "Lifting a dark or underexposed image quickly with one focused control instead of navigating a complete adjustment panel.",
      privacy:
        "Brightness changes run in the browser using the existing Canvas-based editor engine.",
      steps: [
        "Load a dark or underexposed image from your device.",
        "Move Brightness until important details are visible without washing out the image.",
        "Export the brighter result in PNG, JPEG, or WebP.",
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
    slug: "sepia-filter",
    kind: "task",
    family: "filters",
    operation: "filter",
    title: "Sepia Filter Online",
    description:
      "Apply a sepia filter to an image online and export the result directly from your browser.",
    h1: "Apply a sepia filter online",
    intro:
      "Apply a warm sepia tone to any image.",
    activeTool: "filters",
    defaultState: { filterId: "sepia" },
    focus: {
      allowedTools: ["filters", "export"],
      filterIds: ["sepia"],
    },
    relatedSlugs: ["image-filters", "brighten-image", "editor"],
    content: {
      whatItDoes:
        "Sepia Filter applies the shared Sepia preset to give the image a warm, brown-toned treatment. The preset is selected when the image loads.",
      bestFor:
        "Giving a photo a warm sepia treatment with a single focused preset and a direct export path.",
      privacy:
        "The sepia preview and export are created locally in the browser; FastEdit does not store the image.",
      steps: [
        "Load an image locally.",
        "Inspect the applied sepia preview and adjust only if you need a different workflow.",
        "Export the filtered image in your preferred format.",
      ],
      limitations: [
        "Sepia is a preset look, not a restoration tool. It changes color and contrast but does not repair damaged detail.",
      ],
      faqs: [
        {
          question: "Can I use other filters too?",
          answer: "Yes. Open Image Filters for the full preset library, or use the full editor for broader control.",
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

    if (!tool.title.trim() || !tool.h1.trim() || !tool.description.trim() || !tool.intro.trim()) {
      errors.push(`${tool.slug}: title, h1, description, and intro are required`);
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
    if (!isSupported(tool.operation, ["editor", "crop", "adjustment", "filter"] as const)) {
      errors.push(`${tool.slug}: unsupported operation "${tool.operation}"`);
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

  if (errors.length > 0) {
    throw new Error(`Invalid tool registry:\n- ${errors.join("\n- ")}`);
  }
}

validateToolDefinitions();

const toolsBySlug = new Map(toolDefinitions.map((tool) => [tool.slug, tool]));

export function getToolDefinition(slug: string): ToolDefinition | undefined {
  return toolsBySlug.get(slug);
}

export function getIndexableToolDefinitions(): ToolDefinition[] {
  return toolDefinitions.filter((tool) => tool.indexable);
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
