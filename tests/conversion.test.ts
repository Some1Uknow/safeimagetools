import assert from "node:assert/strict";
import test from "node:test";
import {
  getConversionAccept,
  getConversionFilename,
  getConversionFormat,
  getConversionMimeType,
  getDefaultOutputFormat,
  isLossyConversionFormat,
  needsConversionBackground,
} from "../lib/conversion.ts";

const file = (name: string, type = "") => ({ name, type });

test("detects supported conversion formats from MIME types and extensions", () => {
  assert.equal(getConversionFormat(file("photo.jpg", "image/jpeg")), "jpeg");
  assert.equal(getConversionFormat(file("graphic.PNG")), "png");
  assert.equal(getConversionFormat(file("hero.webp", "image/webp")), "webp");
  assert.equal(getConversionFormat(file("image.gif", "image/gif")), null);
});

test("uses a safe default output format for the general converter", () => {
  assert.equal(getDefaultOutputFormat("jpeg"), "png");
  assert.equal(getDefaultOutputFormat("png"), "webp");
  assert.equal(getDefaultOutputFormat("webp"), "jpeg");
});

test("builds accept attributes for focused and general conversion pages", () => {
  assert.equal(getConversionAccept("jpeg"), "image/jpeg,.jpg,.jpeg");
  assert.equal(getConversionAccept("heic"), ".heic,.heif,image/heic,image/heif");
  assert.equal(
    getConversionAccept(),
    "image/png,.png,image/jpeg,.jpg,.jpeg,image/webp,.webp",
  );
});

test("uses output-specific MIME types, filenames, and compression behavior", () => {
  assert.equal(getConversionMimeType("jpeg"), "image/jpeg");
  assert.equal(getConversionFilename("holiday.photo.jpeg", "webp"), "holiday.photo-converted.webp");
  assert.equal(getConversionFilename("", "jpeg"), "image-converted.jpg");
  assert.equal(isLossyConversionFormat("jpeg"), true);
  assert.equal(isLossyConversionFormat("webp"), true);
  assert.equal(isLossyConversionFormat("png"), false);
});

test("requires a background only when converting transparent-capable input to JPG", () => {
  assert.equal(needsConversionBackground("png", "jpeg"), true);
  assert.equal(needsConversionBackground("webp", "jpeg"), true);
  assert.equal(needsConversionBackground("jpeg", "png"), false);
  assert.equal(needsConversionBackground("png", "webp"), false);
});
