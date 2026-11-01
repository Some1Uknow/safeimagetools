import assert from "node:assert/strict";
import test from "node:test";
import {
  PRINT_DPI,
  PRINT_SIZE_PRESETS,
  SHEET_PRESETS,
  computeSheetLayout,
  findPrintSizePreset,
  findSheetPreset,
  getCenteredOffset,
  getCropView,
  getSheetCapacity,
  matchPrintSizePreset,
  mmToPx,
  photoFilename,
  pxToMm,
  readJpegDensity,
  sheetFilename,
  stampJpegDensity,
} from "../lib/passport.ts";

test("converts physical dimensions to 300 PPI pixels with expected rounding", () => {
  assert.equal(mmToPx(35), 413);
  assert.equal(mmToPx(45), 531);
  assert.equal(mmToPx(50.8), 600);
  assert.equal(mmToPx(101.6), 1200);
  assert.equal(mmToPx(152.4), 1800);
  assert.equal(mmToPx(210), 2480);
  assert.equal(mmToPx(297), 3508);
  assert.equal(mmToPx(600, 150), 3543);
  assert.ok(Math.abs(pxToMm(413) - 34.96733333333333) < 0.000001);
});

test("finds presets and preserves custom dimensions", () => {
  assert.equal(findPrintSizePreset("35x45mm")?.widthMm, 35);
  assert.equal(findSheetPreset("a4")?.heightMm, 297);
  assert.equal(matchPrintSizePreset(50.8, 50.8)?.id, "2x2in");
  assert.equal(matchPrintSizePreset(35.04, 45.03)?.id, "35x45mm");
  assert.equal(matchPrintSizePreset(36, 45), undefined);
  assert.equal(PRINT_SIZE_PRESETS.length, 3);
  assert.equal(SHEET_PRESETS.length, 2);
});

test("calculates exact sheet dimensions, capacity, and centred positions", () => {
  const layout = computeSheetLayout({
    sheetWidthMm: 101.6,
    sheetHeightMm: 152.4,
    photoWidthMm: 35,
    photoHeightMm: 45,
    marginMm: 3,
    gapMm: 2,
    requestedCopies: 4,
  });

  assert.deepEqual(
    {
      sheet: [layout.sheetWidthPx, layout.sheetHeightPx],
      photo: [layout.photoWidthPx, layout.photoHeightPx],
      columns: layout.columns,
      rows: layout.rows,
      capacity: layout.capacity,
      placed: layout.placed,
    },
    { sheet: [1200, 1800], photo: [413, 531], columns: 2, rows: 3, capacity: 6, placed: 4 },
  );
  assert.equal(layout.dpi, PRINT_DPI);
  assert.equal(layout.fits, true);
  assert.equal(layout.possible, true);
  assert.equal(
    getSheetCapacity({
      sheetWidthMm: 101.6,
      sheetHeightMm: 152.4,
      photoWidthMm: 35,
      photoHeightMm: 45,
      marginMm: 3,
      gapMm: 2,
    }),
    6,
  );

  for (const [index, position] of layout.positions.entries()) {
    assert.ok(position.x >= layout.marginPx, `copy ${index} starts inside left margin`);
    assert.ok(position.y >= layout.marginPx, `copy ${index} starts inside top margin`);
    assert.ok(position.x + layout.photoWidthPx <= layout.sheetWidthPx - layout.marginPx);
    assert.ok(position.y + layout.photoHeightPx <= layout.sheetHeightPx - layout.marginPx);
    for (const other of layout.positions.slice(index + 1)) {
      const separatedX =
        position.x + layout.photoWidthPx + layout.gapPx <= other.x ||
        other.x + layout.photoWidthPx + layout.gapPx <= position.x;
      const separatedY =
        position.y + layout.photoHeightPx + layout.gapPx <= other.y ||
        other.y + layout.photoHeightPx + layout.gapPx <= position.y;
      assert.ok(separatedX || separatedY, "copies do not overlap");
    }
  }
});

test("places only the copies that fit and reports impossible layouts", () => {
  const limited = computeSheetLayout({
    sheetWidthMm: 101.6,
    sheetHeightMm: 152.4,
    photoWidthMm: 35,
    photoHeightMm: 45,
    marginMm: 3,
    gapMm: 2,
    requestedCopies: 40,
  });
  assert.equal(limited.capacity, 6);
  assert.equal(limited.requested, 40);
  assert.equal(limited.placed, 6);
  assert.equal(limited.fits, false);
  assert.equal(limited.positions.length, 6);

  const impossible = computeSheetLayout({
    sheetWidthMm: 101.6,
    sheetHeightMm: 152.4,
    photoWidthMm: 100,
    photoHeightMm: 100,
    marginMm: 2,
    gapMm: 2,
    requestedCopies: 1,
  });
  assert.equal(impossible.capacity, 0);
  assert.equal(impossible.possible, false);
  assert.equal(impossible.placed, 0);
  assert.deepEqual(impossible.positions, []);
});

test("keeps crop views at the requested aspect and clamps offsets", () => {
  const view = getCropView(240, 160, 35 / 45, 2, 999, -20);
  assert.equal(view.sourceWidth, 62.22222222222222);
  assert.equal(view.sourceHeight, 80);
  assert.equal(view.sourceX, 177.77777777777777);
  assert.equal(view.sourceY, 0);
  assert.ok(Math.abs(view.sourceWidth / view.sourceHeight - 35 / 45) < 0.000001);

  const centred = getCenteredOffset(240, 160, 1, 1);
  assert.deepEqual(centred, { offsetX: 40, offsetY: 0 });
});

test("stamps and reads 300 PPI JPEG JFIF density", () => {
  const jpegWithoutJfif = new Uint8Array([0xff, 0xd8, 0xff, 0xda, 0x00, 0x02]);
  const stamped = stampJpegDensity(jpegWithoutJfif);
  assert.deepEqual(Array.from(stamped.subarray(0, 2)), [0xff, 0xd8]);
  assert.equal(readJpegDensity(stamped), 300);
  assert.equal(stamped.length, jpegWithoutJfif.length + 18);

  const jpegWithJfif = new Uint8Array([
    0xff, 0xd8,
    0xff, 0xe0, 0x00, 0x10,
    0x4a, 0x46, 0x49, 0x46, 0x00,
    0x01, 0x01, 0x01,
    0x00, 0x01, 0x00, 0x01,
    0x00, 0x00,
    0xff, 0xda, 0x00, 0x02,
  ]);
  const patched = stampJpegDensity(jpegWithJfif, PRINT_DPI);
  assert.equal(readJpegDensity(patched), PRINT_DPI);
  assert.equal(patched.length, jpegWithJfif.length);
  assert.equal(readJpegDensity(new Uint8Array([0, 1, 2])), null);
});

test("uses stable JPEG filenames", () => {
  assert.equal(photoFilename(413, 531), "passport-photo-413x531.jpg");
  assert.equal(sheetFilename("4x6in", 6), "passport-photo-sheet-4x6in-6-copies.jpg");
});
