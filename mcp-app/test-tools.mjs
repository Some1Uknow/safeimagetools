import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { createOutputStore } from "./lib/output-store.mjs";
import { WEBSITE_FILTER_PRESETS } from "./lib/image-pipeline.mjs";
import { toolRegistry } from "./tools/index.mjs";

const inputBuffer = await sharp({
  create: {
    width: 640,
    height: 480,
    channels: 4,
    background: { r: 44, g: 112, b: 196, alpha: 1 },
  },
}).png().toBuffer();

const inputServer = createServer((request, response) => {
  if (request.url !== "/sample.png") {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { "content-type": "image/png", "content-length": inputBuffer.byteLength });
  response.end(inputBuffer);
});

await new Promise((resolve) => inputServer.listen(0, "127.0.0.1", resolve));
const { port } = inputServer.address();
const file = {
  file_id: "local-test-image",
  file_name: "sample.png",
  mime_type: "image/png",
  download_url: `http://127.0.0.1:${port}/sample.png`,
};
const outputDirectory = mkdtempSync(join(tmpdir(), "safeimagetools-output-test-"));
const outputStore = createOutputStore({ ttlMs: 60_000, maxItems: 100, directory: outputDirectory });
const context = { publicBaseUrl: "https://test.invalid", outputStore };

for (const definition of toolRegistry.list()) {
  assert.equal(definition._meta?.ui?.resourceUri, "ui://iloveimg/results-v5.html", `${definition.name} must use the shared result card`);
  assert.deepEqual(definition._meta.ui.visibility, ["model"], "The result card must not run image tools itself");
  assert.deepEqual(
    definition.annotations,
    { readOnlyHint: false, destructiveHint: false, openWorldHint: true, idempotentHint: true },
    `${definition.name} must advertise annotations that match remote input fetching and temporary output staging`,
  );
}

const cases = [
  ["transform_image", { file, instruction: "Make this image square, rotate it 90 degrees, apply the vivid filter, and convert to PNG." }],
  ["compress_image", { file, target_kb: 20, format: "webp", quality: 90 }],
  ["resize_image", { file, width: 320, height: 240, mode: "fit", background: "white", position: "center", format: "png", quality: 90 }],
  ["crop_image", { file, aspect_ratio: "1:1", position: "center", format: "webp", quality: 90, background: "#ffffff" }],
  ["convert_image", { file, output_format: "jpeg", quality: 85, background: "#ffffff" }],
  ["rotate_flip_image", { file, rotation: 90, flip_horizontal: true, flip_vertical: false, format: "webp", quality: 90 }],
  ["adjust_image", { file, adjustments: { brightness: 20, contrast: 15, saturation: -10, exposure: 10, highlights: 12, shadows: -8, temperature: 20, tint: -10, vibrance: 18, sharpness: 30, blur: 2, vignette: 20, hue: 12, sepia: 10, grayscale: 8, invert: 100 }, format: "png", quality: 90 }],
  ["apply_filter", { file, filter_id: "cinematic", format: "webp", quality: 90 }],
  ["annotate_image", {
    file,
    texts: [{ text: "Hello", x: 24, y: 24, fontSize: 32, color: "#ffffff", bold: true, italic: false, align: "left" }],
    shapes: [
      { type: "rectangle", x: 16, y: 16, width: 220, height: 72, fill: false, fillColor: "#000000", strokeColor: "#ffffff", strokeWidth: 4 },
      { type: "circle", x: 260, y: 20, width: 40, height: 40, fill: true, fillColor: "#00ff00", strokeColor: "#000000", strokeWidth: 2 },
      { type: "triangle", x: 320, y: 20, width: 40, height: 40, fill: true, fillColor: "#0000ff", strokeColor: "#ffffff", strokeWidth: 2 },
      { type: "line", x: 380, y: 20, width: 40, height: 40, fill: false, fillColor: "#000000", strokeColor: "#ffffff", strokeWidth: 2 },
      { type: "arrow", x: 440, y: 20, width: 40, height: 40, fill: false, fillColor: "#000000", strokeColor: "#ffffff", strokeWidth: 2 },
      { type: "star", x: 500, y: 20, width: 50, height: 50, fill: true, fillColor: "#ffff00", strokeColor: "#000000", strokeWidth: 2 },
    ],
    drawing_paths: [
      { points: [{ x: 20, y: 120 }, { x: 80, y: 160 }, { x: 140, y: 120 }], color: "#ff0000", size: 8, tool: "brush" },
      { points: [{ x: 24, y: 120 }, { x: 80, y: 150 }], color: "#000000", size: 5, tool: "eraser" },
    ],
    format: "png",
    quality: 90,
  }],
  ["edit_image", {
    file,
    instruction: "Combined editor smoke test",
    aspect_ratio: "4:3",
    position: "center",
    resize_width: 300,
    resize_height: 300,
    resize_mode: "fit",
    resize_background: "white",
    rotation: 180,
    flip_horizontal: true,
    flip_vertical: false,
    filter_id: "warm",
    adjustments: { brightness: 10, contrast: 5 },
    texts: [{ text: "Edit", x: 20, y: 20, fontSize: 24, color: "#ffffff", bold: false, italic: false, align: "left" }],
    shapes: [{ type: "circle", x: 80, y: 80, width: 80, height: 80, fill: true, fillColor: "#00ff00", strokeColor: "#000000", strokeWidth: 2 }],
    drawing_paths: [{ points: [{ x: 10, y: 10 }, { x: 30, y: 30 }], color: "#0000ff", size: 4, tool: "brush" }],
    scale: 0.5,
    format: "webp",
    quality: 85,
    background: "#ffffff",
  }],
];

async function runAndAssert(name, rawArgs) {
  const tool = toolRegistry.get(name);
  assert.ok(tool, `${name} should be registered`);
  const args = tool.inputSchema.parse(rawArgs);
  const result = await tool.execute(args, context);
  assert.equal(result.structuredContent.status, "ready", `${name} should be ready`);
  assert.ok(result.structuredContent.output_url, `${name} should return an output URL`);
  assert.ok(result.structuredContent.download_url, `${name} should return a download URL`);
  assert.equal("file_uri" in result.structuredContent, false, `${name} must not fabricate a ChatGPT file reference`);
  assert.equal(result.content.length, 3, `${name} should return text, an inline image, and a previewable resource`);
  const inlineImage = result.content.find((item) => item.type === "image");
  const expectedPreviewMime = result.structuredContent.output_mime_type;
  assert.equal(inlineImage?.mimeType, expectedPreviewMime, `${name} inline image should preserve the output MIME type`);
  assert.ok(Buffer.from(inlineImage?.data ?? "", "base64").byteLength > 0, `${name} should return inline image bytes`);
  assert.equal(result.content.find((item) => item.type === "text")?.text, result.structuredContent.message);
  assert.doesNotMatch(result.structuredContent.message, /https?:\/\//);
  const resource = result.content.find((item) => item.type === "resource_link");
  assert.equal(resource?.uri, result.structuredContent.download_url,
    `${name} resource should use the downloadable asset URL`);
  assert.equal(resource?.mimeType, expectedPreviewMime);
  assert.equal(resource?.name, result.structuredContent.output_file_name);
  const staged = outputStore.readByUri(result.structuredContent.output_url);
  assert.ok(staged, `${name} output should be staged`);
  assert.deepEqual(outputStore.readByUri(result.structuredContent.download_url), staged, `${name} download URL should resolve to the same output`);
  assert.ok(staged.buffer.byteLength > 0, `${name} output should contain bytes`);
  const decoded = await sharp(staged.buffer).metadata();
  assert.ok(decoded.width > 0 && decoded.height > 0, `${name} output should decode`);
  console.log(`${name}: ok (${decoded.width}x${decoded.height}, ${staged.mimeType}, ${staged.buffer.byteLength} bytes)`);
}

for (const [name, rawArgs] of cases) await runAndAssert(name, rawArgs);

const defaultCompressTool = toolRegistry.get("compress_image");
const defaultCompressArgs = defaultCompressTool.inputSchema.parse({ file, target_kb: 20 });
assert.equal(defaultCompressArgs.format, "jpeg", "natural-language compression should default to a ChatGPT-safe JPEG");
await runAndAssert("compress_image", { file, target_kb: 20 });

for (const filterId of Object.keys(WEBSITE_FILTER_PRESETS)) {
  await runAndAssert("apply_filter", { file, filter_id: filterId, format: "webp", quality: 90 });
}

for (const mode of ["crop", "fit", "stretch"]) {
  await runAndAssert("resize_image", { file, width: 300, height: 200, mode, background: "white", position: "center", format: "png", quality: 90 });
}

for (const rotation of [0, 90, 180, 270]) {
  await runAndAssert("rotate_flip_image", { file, rotation, flip_horizontal: rotation === 90, flip_vertical: rotation === 180, format: "webp", quality: 90 });
}

for (const output_format of ["png", "jpeg", "webp"]) {
  await runAndAssert("convert_image", { file, output_format, quality: 85, background: "#ffffff" });
}

for (const aspect_ratio of ["1:1", "4:5", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3"]) {
  await runAndAssert("crop_image", { file, aspect_ratio, position: "center", format: "webp", quality: 90, background: "#ffffff" });
}

for (const target_kb of [20, 50, 100, 200, 500, 1024]) {
  await runAndAssert("compress_image", { file, target_kb, format: "webp", quality: 90 });
}

const batchTool = toolRegistry.get("batch_transform");
const batch = await batchTool.execute(batchTool.inputSchema.parse({
  files: [file, { ...file, file_id: "local-test-image-2", file_name: "sample-2.png" }],
  instruction: "Convert all images to WebP",
}), context);
assert.equal(batch.structuredContent.outputs.length, 2);
for (const output of batch.structuredContent.outputs) {
  assert.ok(outputStore.readByUri(output.output_url));
  assert.ok(outputStore.readByUri(output.download_url));
}
console.log(`batch_transform: ok (${batch.structuredContent.outputs.length} outputs)`);

const exercisedTools = new Set([...cases.map(([name]) => name), "batch_transform"]);
assert.deepEqual(
  new Set(toolRegistry.list().map(({ name }) => name)),
  exercisedTools,
  "the smoke suite must exercise every registered MCP tool",
);

const firstOutput = batch.structuredContent.outputs[0];
const restartedStore = createOutputStore({ ttlMs: 60_000, maxItems: 100, directory: outputDirectory });
assert.ok(restartedStore.readByUri(firstOutput.output_url), "staged output should survive a server restart");
console.log("persistent output store: ok (survives restart)");

const expiringDirectory = mkdtempSync(join(tmpdir(), "safeimagetools-expiry-test-"));
const expiringStore = createOutputStore({ ttlMs: 1, maxItems: 2, directory: expiringDirectory });
const expiring = expiringStore.stage(Buffer.from("expired"), "image/png", "expired.png");
await new Promise((resolve) => setTimeout(resolve, 5));
assert.equal(expiringStore.readById(expiring.id), null, "expired outputs should be removed");
rmSync(expiringDirectory, { recursive: true, force: true });
console.log("persistent output store: ok (expiry enforced)");

inputServer.close();
rmSync(outputDirectory, { recursive: true, force: true });
console.log("all MCP tool smoke tests passed");
