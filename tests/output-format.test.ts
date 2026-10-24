import assert from "node:assert/strict";
import test from "node:test";
import { preservedOutputFormat, outputMime, outputExtension, encodeCanvas } from "../lib/output-format.ts";

for (const format of ["jpeg", "png", "webp"] as const) {
  test(`${format}: edits keep the input format; transparency only promotes JPEG to PNG`, () => {
    const source = { type: `image/${format}`, name: `photo.${format}` };
    assert.equal(preservedOutputFormat(source), format);
    assert.equal(preservedOutputFormat(source, true), format === "jpeg" ? "png" : format);
    assert.equal(outputMime(format), `image/${format}`);
    assert.equal(outputExtension(format), format === "jpeg" ? "jpg" : format);
  });
}
test("original format follows MIME before extension, with extension fallback", () => {
  assert.equal(preservedOutputFormat({ type: "image/jpeg", name: "wrong.webp" }), "jpeg");
  assert.equal(preservedOutputFormat({ type: "", name: "photo.JPG" }), "jpeg");
  assert.equal(preservedOutputFormat({ type: "", name: "photo.webp" }), "webp");
});
test("encoding rejects a browser's silent format fallback", async () => {
  const canvas = { toBlob(callback: BlobCallback) { callback(new Blob(["wrong format"], { type: "image/png" })); } } as HTMLCanvasElement;
  await assert.rejects(encodeCanvas(canvas, "webp"), /could not encode.*WEBP/);
});
test("encoding rejects missing or empty output", async () => {
  for (const blob of [null, new Blob([], { type: "image/jpeg" })]) {
    const canvas = { toBlob(callback: BlobCallback) { callback(blob); } } as HTMLCanvasElement;
    await assert.rejects(encodeCanvas(canvas, "jpeg"), /could not encode/);
  }
});
