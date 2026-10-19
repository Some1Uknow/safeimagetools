import assert from "node:assert/strict";
import test from "node:test";
import { redactionBox, paintRedactions, cleanRedactionPng } from "../lib/redaction.ts";
import sharp from "sharp";
import { metadataFixture, privateText } from "./fixtures/metadata.ts";

test("redaction bounds round outward to cover every selected pixel", () => {
  assert.deepEqual(redactionBox({ x: 1.8, y: 2.9 }, { x: 5.1, y: 7.2 }, 20, 20), { x: 1, y: 2, width: 5, height: 6 });
});
test("drawing in any direction produces the same rectangle", () => {
  const expected = { x: 2, y: 3, width: 5, height: 7 };
  for (const [start, end] of [[{ x: 2, y: 3 }, { x: 7, y: 10 }], [{ x: 7, y: 10 }, { x: 2, y: 3 }], [{ x: 2, y: 10 }, { x: 7, y: 3 }], [{ x: 7, y: 3 }, { x: 2, y: 10 }]]) assert.deepEqual(redactionBox(start, end, 20, 20), expected);
});
test("selections clamp to the image, including edge pixels", () => {
  assert.deepEqual(redactionBox({ x: -10, y: -20 }, { x: 100, y: 100 }, 20, 30), { x: 0, y: 0, width: 20, height: 30 });
  assert.deepEqual(redactionBox({ x: 19.1, y: 29.1 }, { x: 30, y: 40 }, 20, 30), { x: 19, y: 29, width: 1, height: 1 });
});
test("empty selections and points outside the image do not create boxes", () => {
  assert.equal(redactionBox({ x: 3.2, y: 4.8 }, { x: 3.2, y: 4.8 }, 20, 20), null);
  for (const [start, end] of [[{ x: 3, y: 4 }, { x: 3, y: 4 }], [{ x: 30, y: 30 }, { x: 40, y: 40 }], [{ x: 0, y: 0 }, { x: 0, y: 8 }]]) assert.equal(redactionBox(start, end, 20, 20), null);
});
test("generated PNG cleanup removes encoder metadata without changing pixels or transparency", async () => {
  const source = await metadataFixture("png");
  const before = Buffer.from(source);
  const cleaned = Buffer.from(cleanRedactionPng(source));
  assert.equal((await sharp(cleaned).metadata()).exif, undefined);
  assert.ok(!cleaned.includes(Buffer.from(privateText)));
  assert.deepEqual(await sharp(cleaned).raw().toBuffer(), await sharp(source).raw().toBuffer());
  assert.deepEqual(source, before);
  assert.deepEqual(Buffer.from(cleanRedactionPng(cleaned)), cleaned);
});
test("generated PNG cleanup rejects unexpected formats and truncated output", async () => {
  assert.throws(() => cleanRedactionPng(Buffer.from("not a PNG")));
  const source = await metadataFixture("png");
  assert.throws(() => cleanRedactionPng(source.subarray(0, source.length - 1)));
});
test("non-finite coordinates and invalid dimensions fail safely", () => {
  for (const value of [NaN, Infinity, -Infinity]) assert.throws(() => redactionBox({ x: value, y: 0 }, { x: 2, y: 2 }, 20, 20));
  for (const size of [0, -1, 2.5, NaN]) assert.throws(() => redactionBox({ x: 0, y: 0 }, { x: 2, y: 2 }, size, 20));
});
test("painting rejects no-op, excessive and invalid redactions", () => {
  const context = { canvas: { width: 20, height: 20 }, save() {}, restore() {}, fillRect() {} } as unknown as CanvasRenderingContext2D;
  assert.throws(() => paintRedactions(context, []));
  assert.throws(() => paintRedactions(context, Array.from({ length: 101 }, () => ({ x: 0, y: 0, width: 1, height: 1 }))));
  assert.throws(() => paintRedactions(context, [{ x: 0, y: 0, width: -1, height: 1 }]));
});
