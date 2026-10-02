import { z } from "zod";

export const MAX_INPUT_BYTES = 25 * 1024 * 1024;

export const openAIFileObjectSchema = z.object({
  download_url: z.string().url(),
  file_id: z.string().min(1),
  mime_type: z.string().optional(),
  file_name: z.string().optional(),
}).strict();

export const outputFormatSchema = z.enum(["png", "jpeg", "webp"]);
export const qualitySchema = z.number().int().min(1).max(100).default(90);
export const exportScaleSchema = z.union([z.literal(0.5), z.literal(1), z.literal(2), z.literal(3)]).default(1);
export const backgroundSchema = z.string().regex(/^#[0-9a-f]{6}$/i).default("#ffffff");
export const resizeModeSchema = z.enum(["crop", "fit", "stretch"]).default("fit");
export const resizeBackgroundSchema = z.enum(["white", "transparent"]).default("white");
export const cropPositionSchema = z.enum(["center", "top", "bottom", "left", "right"]).default("center");
export const aspectRatioSchema = z.enum([
  "free",
  "1:1",
  "4:5",
  "16:9",
  "9:16",
  "4:3",
  "3:4",
  "3:2",
  "2:3",
]).default("free");

export const adjustmentsSchema = z.object({
  brightness: z.number().min(-100).max(100).optional(),
  contrast: z.number().min(-100).max(100).optional(),
  saturation: z.number().min(-100).max(100).optional(),
  exposure: z.number().min(-100).max(100).optional(),
  highlights: z.number().min(-100).max(100).optional(),
  shadows: z.number().min(-100).max(100).optional(),
  temperature: z.number().min(-100).max(100).optional(),
  tint: z.number().min(-100).max(100).optional(),
  vibrance: z.number().min(-100).max(100).optional(),
  sharpness: z.number().min(0).max(100).optional(),
  blur: z.number().min(0).max(100).optional(),
  vignette: z.number().min(0).max(100).optional(),
  hue: z.number().min(-180).max(180).optional(),
  sepia: z.number().min(0).max(100).optional(),
  grayscale: z.number().min(0).max(100).optional(),
  invert: z.number().min(0).max(100).optional(),
}).strict();

export const cropRectSchema = z.object({
  left: z.number().int().min(0),
  top: z.number().int().min(0),
  width: z.number().int().min(1),
  height: z.number().int().min(1),
}).strict();

export const textOverlaySchema = z.object({
  text: z.string().min(1).max(2000),
  x: z.number().min(-10000).max(10000),
  y: z.number().min(-10000).max(10000),
  fontSize: z.number().min(1).max(2048).default(48),
  fontFamily: z.enum(["Arial", "Helvetica", "Georgia", "Times New Roman", "Courier New", "sans-serif", "serif", "monospace"]).default("Arial"),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).default("#ffffff"),
  bold: z.boolean().default(false),
  italic: z.boolean().default(false),
  align: z.enum(["left", "center", "right"]).default("left"),
}).strict();

export const shapeOverlaySchema = z.object({
  type: z.enum(["rectangle", "circle", "triangle", "line", "arrow", "star"]),
  x: z.number().min(-10000).max(10000),
  y: z.number().min(-10000).max(10000),
  width: z.number().min(-10000).max(10000),
  height: z.number().min(-10000).max(10000),
  fill: z.boolean().default(false),
  fillColor: z.string().regex(/^#[0-9a-f]{6}$/i).default("#3b82f6"),
  strokeColor: z.string().regex(/^#[0-9a-f]{6}$/i).default("#ffffff"),
  strokeWidth: z.number().min(1).max(100).default(3),
}).strict();

export const drawingPathSchema = z.object({
  points: z.array(z.object({
    x: z.number().min(-10000).max(10000),
    y: z.number().min(-10000).max(10000),
  }).strict()).min(2).max(5000),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).default("#ffffff"),
  size: z.number().min(1).max(100).default(8),
  tool: z.enum(["brush", "eraser"]).default("brush"),
}).strict();

const schemaUrl = "http://json-schema.org/draft-07/schema#";

export const imageFilePropertyJson = {
  type: "object",
  properties: {
    download_url: { type: "string", format: "uri" },
    file_id: { type: "string" },
    mime_type: { type: "string" },
    file_name: { type: "string" },
  },
  required: ["download_url", "file_id"],
  additionalProperties: false,
};

export const formatPropertyJson = { type: "string", enum: ["png", "jpeg", "webp"] };
export const qualityPropertyJson = { type: "integer", minimum: 1, maximum: 100, default: 90 };
export const exportScalePropertyJson = { type: "number", enum: [0.5, 1, 2, 3], default: 1 };
export const backgroundPropertyJson = { type: "string", pattern: "^#[0-9a-fA-F]{6}$", default: "#ffffff" };
export const aspectRatioPropertyJson = {
  type: "string",
  enum: ["free", "1:1", "4:5", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3"],
  default: "free",
};
export const positionPropertyJson = {
  type: "string",
  enum: ["center", "top", "bottom", "left", "right"],
  default: "center",
};
export const resizeModePropertyJson = {
  type: "string",
  enum: ["crop", "fit", "stretch"],
  default: "fit",
};
export const resizeBackgroundPropertyJson = {
  type: "string",
  enum: ["white", "transparent"],
  default: "white",
};
export const cropRectPropertyJson = {
  type: "object",
  properties: {
    left: { type: "integer", minimum: 0 },
    top: { type: "integer", minimum: 0 },
    width: { type: "integer", minimum: 1 },
    height: { type: "integer", minimum: 1 },
  },
  required: ["left", "top", "width", "height"],
  additionalProperties: false,
};

export const adjustmentsPropertyJson = {
  type: "object",
  properties: {
    brightness: { type: "number", minimum: -100, maximum: 100 },
    contrast: { type: "number", minimum: -100, maximum: 100 },
    saturation: { type: "number", minimum: -100, maximum: 100 },
    exposure: { type: "number", minimum: -100, maximum: 100 },
    highlights: { type: "number", minimum: -100, maximum: 100 },
    shadows: { type: "number", minimum: -100, maximum: 100 },
    temperature: { type: "number", minimum: -100, maximum: 100 },
    tint: { type: "number", minimum: -100, maximum: 100 },
    vibrance: { type: "number", minimum: -100, maximum: 100 },
    sharpness: { type: "number", minimum: 0, maximum: 100 },
    blur: { type: "number", minimum: 0, maximum: 100 },
    vignette: { type: "number", minimum: 0, maximum: 100 },
    hue: { type: "number", minimum: -180, maximum: 180 },
    sepia: { type: "number", minimum: 0, maximum: 100 },
    grayscale: { type: "number", minimum: 0, maximum: 100 },
    invert: { type: "number", minimum: 0, maximum: 100 },
  },
  additionalProperties: false,
};

export const textOverlayPropertyJson = {
  type: "object",
  properties: {
    text: { type: "string", minLength: 1, maxLength: 2000 },
    x: { type: "number" },
    y: { type: "number" },
    fontSize: { type: "number", minimum: 1, maximum: 2048, default: 48 },
    fontFamily: { type: "string", enum: ["Arial", "Helvetica", "Georgia", "Times New Roman", "Courier New", "sans-serif", "serif", "monospace"], default: "Arial" },
    color: { type: "string", pattern: "^#[0-9a-fA-F]{6}$", default: "#ffffff" },
    bold: { type: "boolean", default: false },
    italic: { type: "boolean", default: false },
    align: { type: "string", enum: ["left", "center", "right"], default: "left" },
  },
  required: ["text", "x", "y"],
  additionalProperties: false,
};

export const shapeOverlayPropertyJson = {
  type: "object",
  properties: {
    type: { type: "string", enum: ["rectangle", "circle", "triangle", "line", "arrow", "star"] },
    x: { type: "number" },
    y: { type: "number" },
    width: { type: "number" },
    height: { type: "number" },
    fill: { type: "boolean", default: false },
    fillColor: { type: "string", pattern: "^#[0-9a-fA-F]{6}$", default: "#3b82f6" },
    strokeColor: { type: "string", pattern: "^#[0-9a-fA-F]{6}$", default: "#ffffff" },
    strokeWidth: { type: "number", minimum: 1, maximum: 100, default: 3 },
  },
  required: ["type", "x", "y", "width", "height"],
  additionalProperties: false,
};

export const drawingPathPropertyJson = {
  type: "object",
  properties: {
    points: {
      type: "array",
      minItems: 2,
      maxItems: 5000,
      items: {
        type: "object",
        properties: { x: { type: "number" }, y: { type: "number" } },
        required: ["x", "y"],
        additionalProperties: false,
      },
    },
    color: { type: "string", pattern: "^#[0-9a-fA-F]{6}$", default: "#ffffff" },
    size: { type: "number", minimum: 1, maximum: 100, default: 8 },
    tool: { type: "string", enum: ["brush", "eraser"], default: "brush" },
  },
  required: ["points"],
  additionalProperties: false,
};

export function makeImageInputSchemaJson(properties, required = []) {
  return {
    type: "object",
    properties: {
      file: imageFilePropertyJson,
      ...properties,
    },
    required: ["file", ...required],
    additionalProperties: false,
    $schema: schemaUrl,
  };
}

export const imageInstructionInputSchemaJson = makeImageInputSchemaJson({
  instruction: {
    type: "string",
    minLength: 1,
    description: "The user's requested image output in natural language.",
  },
}, ["instruction"]);

export const imageOutputSchemaJson = {
  type: "object",
  properties: {
    status: { type: "string", const: "ready" },
    instruction: { type: "string" },
    message: { type: "string" },
    input_file_id: { type: "string" },
    output_format: { type: "string" },
    output_mime_type: { type: "string" },
    output_file_name: { type: "string" },
    output_url: { type: "string", format: "uri" },
    download_url: { type: "string", format: "uri" },
    expires_at: { type: "string", format: "date-time" },
    width: { type: "integer" },
    height: { type: "integer" },
    bytes: { type: "integer" },
  },
  required: [
    "status",
    "instruction",
    "message",
    "output_format",
    "output_mime_type",
    "output_file_name",
    "output_url",
    "download_url",
    "expires_at",
    "width",
    "height",
    "bytes",
  ],
  additionalProperties: false,
  $schema: schemaUrl,
};

export const imageBatchOutputSchemaJson = {
  type: "object",
  properties: {
    status: { type: "string", const: "ready" },
    instruction: { type: "string" },
    message: { type: "string" },
    outputs: {
      type: "array",
      items: imageOutputSchemaJson,
    },
  },
  required: ["status", "instruction", "message", "outputs"],
  additionalProperties: false,
  $schema: schemaUrl,
};
