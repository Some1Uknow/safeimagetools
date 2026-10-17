import assert from "node:assert/strict";
import test from "node:test";
import { hasHeicHeader, validateHeicDimensions } from "../lib/heic-validation.ts";

function header(major: string, compatible = "heic") {
  const buffer = new Uint8Array(24);
  new DataView(buffer.buffer).setUint32(0, buffer.length);
  buffer.set(new TextEncoder().encode(`ftyp${major}`), 4);
  buffer.set(new TextEncoder().encode(compatible), 16);
  return buffer;
}

test("recognizes HEIF brands and rejects AVIF and renamed non-HEIC files", () => {
  assert.equal(hasHeicHeader(header("heic")), true);
  assert.equal(hasHeicHeader(header("mif1")), true);
  assert.equal(hasHeicHeader(header("avif", "mif1")), false);
  assert.equal(hasHeicHeader(new Uint8Array([137, 80, 78, 71])), false);
  const invalid = header("heic");
  new DataView(invalid.buffer).setUint32(0, 400);
  assert.equal(hasHeicHeader(invalid), false);
});

test("checks photo dimensions before RGBA allocation", () => {
  assert.doesNotThrow(() => validateHeicDimensions(4032, 3024));
  assert.doesNotThrow(() => validateHeicDimensions(6000, 4000));
  assert.throws(() => validateHeicDimensions(8000, 6000), /too large/);
  assert.throws(() => validateHeicDimensions(9000, 1), /too large/);
  for (const invalid of [0, -1, NaN, Infinity, 1.5]) assert.throws(() => validateHeicDimensions(invalid, 100), /no usable dimensions/);
});
