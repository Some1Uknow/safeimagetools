import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const dist = path.resolve("dist");
const read = (file) => fs.readFileSync(path.join(dist, file), "utf8");

const focusedResizeRoutes = [
  ["resize-image-1080x1920.html", 1080, 1920],
  ["resize-image-1920x1080.html", 1920, 1080],
];

for (const [file, width, height] of focusedResizeRoutes) {
  const html = read(file);
  const serializedDimensions = new RegExp(
    `&quot;resizeDimensions&quot;:\\[0,\\{[^}]*&quot;width&quot;:\\[0,${width}\\][^}]*&quot;height&quot;:\\[0,${height}\\]`,
  );

  assert.match(
    html,
    serializedDimensions,
    `${file} must serialize its promised ${width} × ${height} locked resize dimensions into the editor task`,
  );
  assert.match(
    html,
    /&quot;activeTool&quot;:\[0,&quot;resize&quot;\]/,
    `${file} must hydrate directly into the resize tool`,
  );
  assert.match(
    html,
    /&quot;allowedTools&quot;:\[1,\[\[0,&quot;resize&quot;\]\]\]/,
    `${file} must keep the focused UI restricted to resize`,
  );
}

const genericResize = read("resize-image.html");
assert.doesNotMatch(
  genericResize,
  /&quot;resizeDimensions&quot;/,
  "the generic resize page must not accidentally lock itself to one preset",
);

const squareWorkflow = read("square-image.html");
for (const marker of [
  "&quot;activeTool&quot;:[0,&quot;resize&quot;]",
  "&quot;defaultResizeDimensions&quot;:[0,{&quot;width&quot;:[0,1080],&quot;height&quot;:[0,1080]}]",
  "&quot;resizeMode&quot;:[0,&quot;fit&quot;]",
  "&quot;allowedResizeModes&quot;:[1,[[0,&quot;fit&quot;]]]",
  "&quot;lockedResizeMode&quot;:[0,&quot;fit&quot;]",
  "&quot;resizeBackground&quot;:[0,&quot;white&quot;]",
  "&quot;squareOutput&quot;:[0,true]",
  "&quot;allowedTools&quot;:[1,[[0,&quot;resize&quot;]]]",
]) {
  assert.ok(squareWorkflow.includes(marker), `square-image must serialize ${marker}`);
}

const squareCropper = read("square-image-cropper.html");
for (const marker of [
  "&quot;activeTool&quot;:[0,&quot;crop&quot;]",
  "&quot;lockedAspectRatio&quot;:[0,&quot;1:1&quot;]",
]) {
  assert.ok(squareCropper.includes(marker), `square-image-cropper must serialize ${marker}`);
}

const passportWorkflow = read("passport-size-photo.html");
assert.doesNotMatch(passportWorkflow, /&quot;resizeFormat&quot;/, "passport crop must preserve the uploaded file format");
for (const marker of [
  "&quot;activeTool&quot;:[0,&quot;crop&quot;]",
  "&quot;allowedTools&quot;:[1,[[0,&quot;crop&quot;]]]",
  "&quot;resizeDimensions&quot;:[0,{&quot;width&quot;:[0,600],&quot;height&quot;:[0,600]}]",
  "&quot;resizeMode&quot;:[0,&quot;crop&quot;]",
  "&quot;allowedResizeModes&quot;:[1,[[0,&quot;crop&quot;]]]",
  "&quot;lockedResizeMode&quot;:[0,&quot;crop&quot;]",
  "&quot;squareOutput&quot;:[0,true]",
  "&quot;continueAfterCrop&quot;:[0,true]",
]) {
  assert.ok(passportWorkflow.includes(marker), `passport-size-photo must serialize ${marker}`);
}
assert.doesNotMatch(
  passportWorkflow,
  /&quot;allowedTools&quot;:\[1,\[\[0,&quot;crop&quot;\],\[0,&quot;resize&quot;\]\]\]/,
  "passport-size-photo must not expose a direct resize workflow before the manual crop",
);

console.log("Verified focused resize routes and the split square fit/crop workflows serialize their intended settings.");
