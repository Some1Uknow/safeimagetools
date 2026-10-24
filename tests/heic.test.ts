import assert from "node:assert/strict";
import test from "node:test";
import {
  categorizeHeicFailure,
  HeicDiagnosticError,
  getHeifContainerBrand,
  hasHeicHeader,
  inspectHeicFile,
  normalizeBrowserReportedMimeType,
  normalizeImageExtension,
  validateHeicDimensions,
} from "../lib/heic-validation.ts";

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

test("accepts a valid HEIF ftyp box whose declared size exceeds the inspected header prefix", () => {
  const prefix = new Uint8Array(64);
  const view = new DataView(prefix.buffer);
  view.setUint32(0, 96);
  prefix.set(new TextEncoder().encode("ftypheic"), 4);
  view.setUint32(12, 0); // minor version
  prefix.set(new TextEncoder().encode("mif1heix"), 16);
  assert.equal(hasHeicHeader(prefix, 128), true);
  assert.equal(getHeifContainerBrand(prefix), "heic");
});

test("normalizes browser MIME and extension to safe diagnostic values", () => {
  assert.equal(normalizeBrowserReportedMimeType(" Image/HEIC; codecs=hevc "), "image/heic");
  assert.equal(normalizeBrowserReportedMimeType(""), "empty");
  assert.equal(normalizeBrowserReportedMimeType("application/private-value"), "other");
  assert.equal(normalizeImageExtension("photo.HEIF"), "heif");
  assert.equal(normalizeImageExtension("private.customer.name.heic"), "heic");
  assert.equal(normalizeImageExtension("secret-name"), "none");
  assert.equal(normalizeImageExtension("photo.custom-extension"), "other");
});

test("HEIC inspection records normalized validation details without returning a filename", async () => {
  const bytes = header("heic", "mif1");
  const file = {
    name: "private-photo.heic",
    type: "image/heic",
    size: bytes.length,
    slice: (start: number, end: number) => ({
      arrayBuffer: async () => bytes.slice(start, end).buffer,
    }),
  };
  const inspection = await inspectHeicFile(file);
  assert.equal(inspection.valid, true);
  assert.deepEqual(inspection.diagnostics, {
    browser_reported_mime_type: "image/heic",
    normalized_extension: "heic",
    heif_container_brand: "heic",
    validation_stage: "container_signature",
    normalized_error_code: "none",
  });
  assert.equal("name" in inspection, false);
  assert.equal("filename" in inspection.diagnostics, false);
});

test("HEIC inspection distinguishes unsupported container, file size, and validation stage", async () => {
  let readAttempted = false;
  const unsupported = await inspectHeicFile({
    name: "renamed.heic",
    type: "image/heic",
    size: 8,
    slice: () => ({ arrayBuffer: async () => { readAttempted = true; return new Uint8Array(8).buffer; } }),
  });
  assert.equal(readAttempted, true);
  assert.equal(unsupported.diagnostics.validation_stage, "container_signature");
  assert.equal(unsupported.diagnostics.normalized_error_code, "unsupported_container");
  assert.equal(categorizeHeicFailure(new HeicDiagnosticError(unsupported.error_message!, unsupported.diagnostics)), "unsupported_format");

  readAttempted = false;
  const tooLarge = await inspectHeicFile({
    name: "large.heic",
    type: "image/heic",
    size: 20 * 1024 * 1024 + 1,
    slice: () => ({ arrayBuffer: async () => { readAttempted = true; return new ArrayBuffer(0); } }),
  });
  assert.equal(readAttempted, false);
  assert.equal(tooLarge.diagnostics.validation_stage, "file_size");
  assert.equal(tooLarge.diagnostics.normalized_error_code, "file_too_large");
});

test("checks photo dimensions before RGBA allocation", () => {
  assert.doesNotThrow(() => validateHeicDimensions(4032, 3024));
  assert.doesNotThrow(() => validateHeicDimensions(6000, 4000));
  assert.throws(() => validateHeicDimensions(8000, 6000), /too large/);
  assert.throws(() => validateHeicDimensions(9000, 1), /too large/);
  for (const invalid of [0, -1, NaN, Infinity, 1.5]) assert.throws(() => validateHeicDimensions(invalid, 100), /no usable dimensions/);
});

test("maps HEIC failures to precise analytics categories", () => {
  assert.equal(
    categorizeHeicFailure(new Error("Choose a HEIC or HEIF photo. Renaming another file won't convert it.")),
    "unsupported_format",
  );
  assert.equal(categorizeHeicFailure(new Error("Choose a HEIC photo under 20 MB.")), "invalid_image");
  assert.equal(
    categorizeHeicFailure(new Error("This photo is too large to convert here. Export it as JPG from your Photos app instead.")),
    "invalid_image",
  );
  assert.equal(categorizeHeicFailure(new Error("Your browser could not create the JPG.")), "encoding_failure");
  assert.equal(categorizeHeicFailure(new Error("This HEIC photo could not be decoded.")), "image_decode_error");
  assert.equal(categorizeHeicFailure(new Error("decode failed"), true), "encoding_failure");
});
