/**
 * Batch 4D.6 — Frontier Browser Feasibility Benchmark
 *
 * Staging-only test. Run explicitly:
 *   pnpm test:e2e:frontier -- --project=desktop-chrome
 *
 * This test does NOT touch production code. It uses:
 *   - The existing onnxruntime-web WASM bundle already built in dist/_astro/
 *   - The Frontier ONNX file from ~/Downloads/AI-detector-benchmark/frontier.onnx
 *   - Reference logits from the Node.js benchmark (results-frontier-strict-final.json)
 *
 * It answers the feasibility question:
 *   Can Frontier 5-crop run in the browser without unacceptable download time,
 *   memory, latency, or UI blocking?
 *
 * Preprocessing parity compares browser OffscreenCanvas + ORT WASM output
 * against the Node.js benchmark's onnxruntime-node + sharp results.
 * Tolerances: tiered per engine from measured first runs; see the fixture
 * section below. Chromium: five-crop mean 0.05, per-region 0.1, center 1.0.
 * Other engines: sanity guards 0.5 / 1.0 / 2.5. Alpha PNGs are a documented
 * divergence, not asserted.
 *
 * Constraints:
 *   - Does NOT change the production worker, components, or detector constants.
 *   - Does NOT serve Frontier to real users.
 *   - Does NOT tune thresholds or make accuracy claims.
 *   - Commits to staging only.
 */

import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { test, expect, type Page } from "@playwright/test";

// ---------------------------------------------------------------------------
// Golden fixtures: reference logits from the Node.js Frontier benchmark
// (onnxruntime-node + sharp, reproducible via scripts/benchmark-ai-detector.mjs)
//
// Two fixture groups:
//
// 1. STRICT_FIXTURES: opaque JPEGs. Canvas 2D and sharp decode them to the
//    same RGB pixels, so raw logits must match within LOGIT_TOLERANCE.
//    References were generated with the committed reproducible harness:
//      node --experimental-strip-types scripts/benchmark-ai-detector.mjs \
//        --profile scripts/detector-profiles/community-forensics-frontier-2026-08.json \
//        --manifest <manifest> --model frontier.onnx --output results.json
//
// 2. ALPHA_DIVERGENCE_FIXTURES: PNGs with transparency. Node benchmarking
//    uses sharp().removeAlpha(), which keeps stored RGB values, while browser
//    Canvas 2D premultiplies against black, so transparent pixels decode to
//    RGB 0. No tolerance can bridge that difference (measured drift is above
//    5 logits on wordmark.png). The test asserts these fixtures still load
//    and produce finite logits, and logs the drift for the record. It does
//    not assert parity for them.
//
// Tolerances are tiered from the first measured browser runs (2026-11-06,
// WASM) rather than guessed, and split per engine family:
//
// Chromium (measured): five-crop mean drift 0.003 to 0.015, guarded at 0.05
// (LOGIT_TOLERANCE). The five-crop mean is the number that decides whether
// the pipeline is usable, and averaging cancels resampler noise almost
// perfectly. Per-region drift stays at or under 0.054, guarded at 0.1.
// Center-crop drift runs 0.55 to 0.68, guarded at 1.0. A single 384² crop
// after a 440-edge bilinear resize magnifies the difference between sharp
// and canvas resampling. Upstream, the same fp16 model drifted mean 0.105
// and max 2.87 between ONNX and PyTorch even with identical sharp
// preprocessing (reports/ai-detector/frontier-exploratory-benchmark.md), so
// sub-logit center-crop drift is model noise, not a harness bug.
//
// WebKit (measured): its canvas resampling differs further from sharp.
// Center drift was about 1.5, five-crop mean 0.2 to 0.26, per-region up to
// 0.69, while latencies were the same. Non-Chromium engines therefore get
// wider sanity guards (center 2.5, mean 0.5, region 1.0) that still catch
// real breakage: an alpha leak or a wrong crop plan produces a drift above
// 5. Firefox was not measurable in this run and gets the same sanity tier.
//   - alpha PNG fixtures: parity is not asserted on any engine (structural
//     divergence above).
//
// Images are small files already in the repository (no external download).
// ---------------------------------------------------------------------------
const LOGIT_TOLERANCE = 0.05; // five-crop mean raw-logit difference (chromium)
const REGION_LOGIT_TOLERANCE = 0.1; // per-region raw-logit difference (chromium)
const CENTER_LOGIT_TOLERANCE = 1.0; // center-crop raw-logit difference (chromium)
const SANITY_LOGIT_TOLERANCE = 0.5; // five-crop mean (non-chromium engines)
const SANITY_REGION_LOGIT_TOLERANCE = 1.0; // per-region (non-chromium engines)
const SANITY_CENTER_LOGIT_TOLERANCE = 2.5; // center-crop (non-chromium engines)

interface GoldenFixture {
  name: string;
  /** Path relative to workspace root, served at /<path> by the test server */
  relativePath: string;
  /** Node benchmark center-crop rawLogit */
  centerRawLogit: number;
  /** Node benchmark five-crop mean rawLogit */
  multiRawLogit: number;
  /** Node benchmark five-crop individual region rawLogits [top-left, top-right, bottom-left, bottom-right, center] */
  multiRegionLogits: [number, number, number, number, number];
}

const STRICT_FIXTURES: GoldenFixture[] = [
  {
    name: "worked-source.jpg",
    relativePath: "public/examples/worked/source.jpg",
    centerRawLogit: 7.4375,
    multiRawLogit: -0.2826416015625,
    multiRegionLogits: [-3.845703125, -2.392578125, 1.0185546875, 0.1053466796875, 3.701171875],
  },
  {
    name: "flip-image.jpg",
    relativePath: "public/examples/guides/flip-image.jpg",
    centerRawLogit: 6.03125,
    multiRawLogit: -2.80390625,
    multiRegionLogits: [-5.21875, -4.90625, -2.94140625, -2.064453125, 1.111328125],
  },
];

const ALPHA_DIVERGENCE_FIXTURES: GoldenFixture[] = [
  {
    name: "safeimagetools-wordmark.png",
    relativePath: "public/brand/safeimagetools-wordmark.png",
    centerRawLogit: -3.179688,
    multiRawLogit: 1.804810,
    multiRegionLogits: [0.417724, 3.498047, 2.257813, 2.699219, 0.151245],
  },
  {
    name: "og-image.png",
    relativePath: "public/og-image.png",
    centerRawLogit: 0.437744,
    multiRawLogit: 1.024390,
    multiRegionLogits: [1.808594, 1.666016, 0.058960, -0.739746, 2.328125],
  },
];

// ---------------------------------------------------------------------------
// Frontier model constants (from scripts/detector-profiles/community-forensics-frontier-2026-08.json)
// ---------------------------------------------------------------------------
const FRONTIER_SHA256 = "d75791ba2fa59146025d342cfaafa9ddeab24af117642a94f752ee4c1619375d";
const FRONTIER_BYTES = 43_778_110;
/** URL path at which the test serves the Frontier ONNX (intercepted via page.route) */
const FRONTIER_BENCHMARK_URL = "http://127.0.0.1:4345/_frontier-benchmark-model/frontier.onnx";
const FRONTIER_MODEL_PATH = join(homedir(), "Downloads", "AI-detector-benchmark", "frontier.onnx");
const WORKSPACE_ROOT = resolve(new URL("../../", import.meta.url).pathname);

// Preprocessing constants — identical to Detectra (same pipeline)
const FRONTIER_RESIZE_EDGE = 440;
const FRONTIER_INPUT_SIZE = 384;
const FIVE_CROP_REGION_FRACTION = 0.5;
const FRONTIER_CALIBRATION_INTERCEPT = -0.7403357915937764; // slope=1.0

// ---------------------------------------------------------------------------
// ORT assets served locally from node_modules/onnxruntime-web/dist/ via route
// interception. This avoids any CDN dependency and ensures reproducibility.
// The WASM binary (asyncify variant) is the already-optimized file from dist/.
// ---------------------------------------------------------------------------
const ORT_BASE_URL = "http://127.0.0.1:4345/_ort-wasm";
const ORT_NODE_MODULES = new URL("../../node_modules/onnxruntime-web/dist/", import.meta.url).pathname;

function buildHarnessHTML(): string {
  return `<!doctype html><html><head><meta charset="utf-8">
<script type="importmap">
{"imports":{"onnxruntime-web/wasm":"${ORT_BASE_URL}/ort.wasm.bundle.min.mjs"}}
<\/script>
</head><body>
<script type="module">
const MODEL_URL = ${JSON.stringify(FRONTIER_BENCHMARK_URL)};
const RESIZE_EDGE = ${FRONTIER_RESIZE_EDGE};
const INPUT_SIZE = ${FRONTIER_INPUT_SIZE};
const REGION_FRACTION = ${FIVE_CROP_REGION_FRACTION};
const MEANS = [0.485,0.456,0.406], STDS = [0.229,0.224,0.225];
const CAL_INTERCEPT = ${FRONTIER_CALIBRATION_INTERCEPT};
const FRONTIER_SHA256 = ${JSON.stringify(FRONTIER_SHA256)};
const FIXTURES = ${JSON.stringify([
  ...STRICT_FIXTURES.map(f => ({ ...f, parity: "strict" })),
  ...ALPHA_DIVERGENCE_FIXTURES.map(f => ({ ...f, parity: "documented-drift" })),
])};

window.__results = {};
window.__done = false;
window.__error = null;

// ---- Pure utilities --------------------------------------------------------
const sigmoid = x => 1/(1+Math.exp(-x));
const calibrate = r => sigmoid(r + CAL_INTERCEPT); // Frontier: slope=1.0

async function sha256hex(buf) {
  const d = await crypto.subtle.digest("SHA-256", buf);
  return [...new Uint8Array(d)].map(b=>b.toString(16).padStart(2,"0")).join("");
}

// Convert RGBA getImageData() pixels → planar NCHW float32 (ImageNet normalised)
function pixelsToF32(data, w, h) {
  const f = new Float32Array(3*w*h), p = w*h;
  for (let i=0;i<p;i++) {
    f[i]     = (data[i*4]  /255 - MEANS[0])/STDS[0];
    f[p+i]   = (data[i*4+1]/255 - MEANS[1])/STDS[1];
    f[p*2+i] = (data[i*4+2]/255 - MEANS[2])/STDS[2];
  }
  return f;
}

// Center-crop preprocessing (mirrors production worker: resize short-edge → crop)
function centerCropPixels(bmp) {
  const scale = RESIZE_EDGE/Math.min(bmp.width,bmp.height);
  const rw = Math.max(INPUT_SIZE, Math.round(bmp.width*scale));
  const rh = Math.max(INPUT_SIZE, Math.round(bmp.height*scale));
  const c   = new OffscreenCanvas(rw,rh);
  const ctx = c.getContext("2d",{willReadFrequently:true});
  ctx.imageSmoothingEnabled=true; ctx.imageSmoothingQuality="high";
  ctx.drawImage(bmp,0,0,rw,rh);
  return ctx.getImageData(Math.floor((rw-INPUT_SIZE)/2), Math.floor((rh-INPUT_SIZE)/2), INPUT_SIZE, INPUT_SIZE).data;
}

// Five-crop: 5 square regions each covering REGION_FRACTION * min(w,h)
// Matches lib/ai-detector-benchmark.ts fiveRegionCrops() + buildVariantTensors()
function fiveRegionPixelSets(bmp) {
  const w=bmp.width, h=bmp.height;
  const sz = Math.max(1, Math.round(Math.min(w,h)*REGION_FRACTION));
  const ml=Math.max(0,w-sz), mt=Math.max(0,h-sz);
  const regions = [
    {name:"top-left",    l:0,                 t:0},
    {name:"top-right",   l:ml,                t:0},
    {name:"bottom-left", l:0,                 t:mt},
    {name:"bottom-right",l:ml,                t:mt},
    {name:"center",      l:Math.round(ml/2),  t:Math.round(mt/2)},
  ];
  return regions.map(({name,l,t})=>{
    // Extract region from original bitmap, resize directly to INPUT_SIZE (matching benchmark)
    const dst = new OffscreenCanvas(INPUT_SIZE,INPUT_SIZE);
    const dc  = dst.getContext("2d",{willReadFrequently:true});
    dc.imageSmoothingEnabled=true; dc.imageSmoothingQuality="high";
    dc.drawImage(bmp, l,t,sz,sz, 0,0,INPUT_SIZE,INPUT_SIZE);
    return {name, pixels: dc.getImageData(0,0,INPUT_SIZE,INPUT_SIZE).data};
  });
}

// ---- Main benchmark --------------------------------------------------------
async function run() {
  const R = window.__results;

  // 1. Model download + integrity verification
  const t_dl = performance.now();
  const resp = await fetch(MODEL_URL);
  if (!resp.ok) throw new Error("model fetch failed: "+resp.status);
  const modelBuf = await resp.arrayBuffer();
  R.coldDownloadMs = Math.round(performance.now()-t_dl);
  R.modelBytes     = modelBuf.byteLength;
  R.sha256         = await sha256hex(modelBuf);
  R.sha256Match    = R.sha256 === FRONTIER_SHA256;

  // 2. ArrayBuffer copy latency (baseline for warm/cached path)
  const t_copy = performance.now();
  const warmBuf = modelBuf.slice(0);
  R.warmCopyMs = Math.round(performance.now()-t_copy);

  // 3. Record WebGPU availability (informational; primary test uses WASM)
  R.webgpuAvailable = ("gpu" in navigator);

  // 4. Cold WASM session init (model → InferenceSession)
  const wasmOrt = await import("onnxruntime-web/wasm");
  wasmOrt.env.wasm.numThreads = 1;
  wasmOrt.env.wasm.proxy      = false;
  // Override WASM binary location to use the pre-built optimized file in dist/_astro/
  // (avoids fetching from jsdelivr; the already-served asyncify WASM is the correct one)
  wasmOrt.env.wasm.wasmPaths = "/_astro/";
  const t_init = performance.now();
  const session = await wasmOrt.InferenceSession.create(modelBuf.slice(0), {
    executionProviders: ["wasm"], graphOptimizationLevel: "all"
  });
  R.coldInitMs = Math.round(performance.now()-t_init);
  R.provider   = "wasm";

  // Warmup inference (zeroed tensor)
  const warmupT = new wasmOrt.Tensor("float32", new Float32Array(3*INPUT_SIZE*INPUT_SIZE), [1,3,INPUT_SIZE,INPUT_SIZE]);
  const t_wu = performance.now();
  await session.run({[session.inputNames[0]]: warmupT});
  R.warmupMs = Math.round(performance.now()-t_wu);

  // 5. Warm session init (bytes already in memory; measures parse+JIT cost only)
  const t_warm = performance.now();
  const session2 = await wasmOrt.InferenceSession.create(warmBuf, {
    executionProviders: ["wasm"], graphOptimizationLevel: "all"
  });
  await session2.run({[session2.inputNames[0]]: warmupT});
  R.warmInitMs = Math.round(performance.now()-t_warm);
  session2.release?.();

  // 6. Per-fixture inference + preprocessing parity
  R.fixtures = [];
  for (const fix of FIXTURES) {
    const imgPath = fix.relativePath.startsWith("/") ? fix.relativePath : "/"+fix.relativePath;
    const imgResp = await fetch(imgPath);
    if (!imgResp.ok) { R.fixtures.push({name:fix.name, error:"fetch failed "+imgResp.status}); continue; }
    const bmp = await createImageBitmap(new Blob([await imgResp.arrayBuffer()]), {colorSpaceConversion:"none", imageOrientation:"none"});

    // Center-crop inference
    const ccPx  = centerCropPixels(bmp);
    const ccF32 = pixelsToF32(ccPx, INPUT_SIZE, INPUT_SIZE);
    const ccT   = new wasmOrt.Tensor("float32", ccF32, [1,3,INPUT_SIZE,INPUT_SIZE]);
    const t_cc  = performance.now();
    const ccOut = await session.run({[session.inputNames[0]]: ccT});
    const ccMs  = performance.now()-t_cc;
    const ccLogit = Number(ccOut[session.outputNames[0]].data[0]);

    // Five-crop inference
    const regions = fiveRegionPixelSets(bmp);
    bmp.close();
    const regionLogits = [];
    const t_mc = performance.now();
    for (const {pixels} of regions) {
      const f32  = pixelsToF32(pixels, INPUT_SIZE, INPUT_SIZE);
      const rt   = new wasmOrt.Tensor("float32", f32, [1,3,INPUT_SIZE,INPUT_SIZE]);
      const rout = await session.run({[session.inputNames[0]]: rt});
      regionLogits.push(Number(rout[session.outputNames[0]].data[0]));
    }
    const mcMs   = performance.now()-t_mc;
    const mcLogit = regionLogits.reduce((a,b)=>a+b,0)/regionLogits.length;

    R.fixtures.push({
      name:               fix.name,
      parity:             fix.parity,
      centerRawLogit:     ccLogit,
      centerRawLogitRef:  fix.centerRawLogit,
      centerLogitDiff:    Math.abs(ccLogit-fix.centerRawLogit),
      multiRawLogit:      mcLogit,
      multiRawLogitRef:   fix.multiRawLogit,
      multiLogitDiff:     Math.abs(mcLogit-fix.multiRawLogit),
      regionLogits,
      regionLogitDiffs:   regionLogits.map((v,i)=>Math.abs(v-fix.multiRegionLogits[i])),
      centerInferenceMs:  Math.round(ccMs),
      fiveCropInferenceMs:Math.round(mcMs),
      centerProbCalibrated: calibrate(ccLogit),
      multiProbCalibrated:  calibrate(mcLogit),
    });
  }

  // 7. Synthetic five-crop: 1024×1024
  {
    const c = new OffscreenCanvas(1024,1024);
    const ctx = c.getContext("2d"); ctx.fillStyle="#7a8c9b"; ctx.fillRect(0,0,1024,1024);
    const bmp = c.transferToImageBitmap();
    const regions = fiveRegionPixelSets(bmp); bmp.close();
    const t0 = performance.now();
    for (const {pixels} of regions) {
      const rt = new wasmOrt.Tensor("float32", pixelsToF32(pixels,INPUT_SIZE,INPUT_SIZE), [1,3,INPUT_SIZE,INPUT_SIZE]);
      await session.run({[session.inputNames[0]]: rt});
    }
    R.synthetic1024FiveCropMs = Math.round(performance.now()-t0);
  }

  // 8. Large image: 4000×3000 center-crop preprocessing latency
  {
    const c = new OffscreenCanvas(4000,3000);
    const ctx = c.getContext("2d"); ctx.fillStyle="#3c5a72"; ctx.fillRect(0,0,4000,3000);
    const bmp = c.transferToImageBitmap();
    const t0 = performance.now();
    const px = centerCropPixels(bmp); bmp.close();
    const ct = new wasmOrt.Tensor("float32", pixelsToF32(px,INPUT_SIZE,INPUT_SIZE), [1,3,INPUT_SIZE,INPUT_SIZE]);
    await session.run({[session.inputNames[0]]: ct});
    R.large4000x3000CenterMs = Math.round(performance.now()-t0);
  }

  // 9. Memory (Chrome-only; informational)
  R.memoryBytes = null;
  try {
    if (typeof performance.measureUserAgentSpecificMemory === "function") {
      const m = await performance.measureUserAgentSpecificMemory();
      R.memoryBytes = m.bytes;
    }
  } catch {}

  // 10. Main-thread responsiveness: rAF must fire while async inference awaits
  {
    let rafFired = false;
    const rafP = new Promise(res=>requestAnimationFrame(()=>{rafFired=true;res();}));
    const c = new OffscreenCanvas(512,512);
    const ctx = c.getContext("2d"); ctx.fillStyle="#a0b0c0"; ctx.fillRect(0,0,512,512);
    const bmp = c.transferToImageBitmap();
    const px = centerCropPixels(bmp); bmp.close();
    const t2 = new wasmOrt.Tensor("float32", pixelsToF32(px,INPUT_SIZE,INPUT_SIZE), [1,3,INPUT_SIZE,INPUT_SIZE]);
    await Promise.all([session.run({[session.inputNames[0]]:t2}), rafP]);
    R.rafFiredDuringInference = rafFired;
  }

  // 11. Repeated inference consistency (3 identical runs, same Float32Array)
  {
    const c = new OffscreenCanvas(800,600);
    const ctx = c.getContext("2d"); ctx.fillStyle="#6a7f8c"; ctx.fillRect(0,0,800,600);
    const bmp = c.transferToImageBitmap();
    const px = centerCropPixels(bmp); bmp.close();
    const f32 = pixelsToF32(px, INPUT_SIZE, INPUT_SIZE);
    const runs = [];
    for (let i=0;i<3;i++) {
      const tt = new wasmOrt.Tensor("float32", f32.slice(), [1,3,INPUT_SIZE,INPUT_SIZE]);
      const t0 = performance.now();
      const out = await session.run({[session.inputNames[0]]:tt});
      runs.push({logit:Number(out[session.outputNames[0]].data[0]), ms:Math.round(performance.now()-t0)});
    }
    R.repeatedInferenceRuns       = runs;
    R.repeatedInferenceConsistent = runs.every(r=>Math.abs(r.logit-runs[0].logit)<1e-5);
  }

  // 12. WASM abort note
  R.abortNoteWasm = "WASM sessions run to completion; cancel is implemented by discarding results in the outer worker (existing production pattern).";

  // Cleanup
  session.release?.();
  R.sessionReleased = true;
  window.__done = true;
}

run().catch(err => {
  window.__error = String(err);
  window.__done = true;
});
</script></body></html>`;
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

test.describe("Frontier browser feasibility @staging", () => {
  test.beforeAll(async () => {
    // Skip the entire describe block if the Frontier model is not on disk.
    // This prevents the test from failing in CI environments that do not have
    // the local benchmark assets.
    const exists = await readFile(FRONTIER_MODEL_PATH).then(() => true, () => false);
    if (!exists) test.skip();
  });

  /**
   * Loads the harness HTML into the page, routes the model + fixture files,
   * waits for completion, and returns the results object.
   */
  async function loadResults(page: Page, browserName: string): Promise<Record<string, unknown>> {
    const modelBytes = await readFile(FRONTIER_MODEL_PATH);

    // Serve Frontier model at the benchmark URL (intercepted locally)
    await page.route(`**/_frontier-benchmark-model/**`, route =>
      route.fulfill({
        status: 200,
        contentType: "application/octet-stream",
        body: modelBytes,
        headers: { "Content-Length": String(modelBytes.byteLength) },
      }),
    );

    // Serve ORT WASM module and binary from node_modules (fully offline, reproducible)
    // ORT's ort.wasm.bundle.min.mjs internally imports ort-wasm-simd-threaded.mjs from
    // wasmPaths (/_astro/). Intercept all /_astro/ort-wasm-* requests and serve from
    // node_modules/onnxruntime-web/dist/ (JS files) or dist/_astro/ (WASM binaries).
    await page.route(`**/_ort-wasm/**`, async route => {
      const url = new URL(route.request().url());
      const filename = url.pathname.replace(/^\/_ort-wasm\//, "");
      const localPath = join(ORT_NODE_MODULES, filename);
      const bytes = await readFile(localPath).catch(() => null);
      if (!bytes) { await route.continue(); return; }
      const contentType = filename.endsWith(".wasm") ? "application/wasm" : "text/javascript";
      await route.fulfill({ status: 200, contentType, body: bytes });
    });

    // ORT secondary module and WASM binary requests via /_astro/
    await page.route(url => url.pathname.startsWith("/_astro/ort-wasm-simd-threaded"), async route => {
      const pathname = new URL(route.request().url()).pathname;
      const requestedFile = pathname.split("/").pop() ?? "";
      // WASM binaries: serve from the optimized versions in dist/_astro/
      if (requestedFile.endsWith(".wasm")) {
        const distFile = requestedFile.includes("asyncify")
          ? "ort-wasm-simd-threaded.asyncify-D5D0fo7z.wasm"
          : "ort-wasm-simd-threaded-DcHrbrbl.wasm";
        const bytes = await readFile(join(WORKSPACE_ROOT, "dist", "_astro", distFile)).catch(() => null);
        if (bytes) { await route.fulfill({ status: 200, contentType: "application/wasm", body: bytes }); return; }
      }
      // MJS files: serve from node_modules. Try the requested name verbatim
      // first, because unhashed names like ort-wasm-simd-threaded.mjs exist
      // directly. Then fall back to stripping a Vite-style 8-char hash
      // suffix. The fallback alone would corrupt "simd-threaded" because
      // "threaded" is itself exactly 8 characters.
      if (requestedFile.endsWith(".mjs")) {
        const candidates = [requestedFile, requestedFile.replace(/-[A-Za-z0-9]{8}\.mjs$/, ".mjs")];
        for (const candidate of candidates) {
          const bytes = await readFile(join(ORT_NODE_MODULES, candidate)).catch(() => null);
          if (bytes) { await route.fulfill({ status: 200, contentType: "text/javascript", body: bytes }); return; }
        }
      }
      await route.continue();
    });

    // Serve the harness HTML at a localhost URL (required for crypto.subtle secure context)
    await page.route(`**/frontier-feasibility-harness`, route =>
      route.fulfill({
        status: 200,
        contentType: "text/html; charset=utf-8",
        body: buildHarnessHTML(),
      }),
    );

    // Serve in-repo fixture images from workspace
    await page.route(`**/public/**`, async route => {
      const url = new URL(route.request().url());
      const localPath = join(WORKSPACE_ROOT, url.pathname);
      const bytes = await readFile(localPath).catch(() => null);
      if (!bytes) { await route.continue(); return; }
      const ext = (url.pathname.split(".").pop() ?? "").toLowerCase();
      const mime: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg" };
      await route.fulfill({ status: 200, contentType: mime[ext] ?? "application/octet-stream", body: bytes });
    });

    // Navigate to the harness via localhost (gives secure context for crypto.subtle)
    await page.goto("http://127.0.0.1:4345/frontier-feasibility-harness");
    await page.waitForFunction(() => window.__done === true, { timeout: 300_000 });

    const error: string | null = await page.evaluate(() => window.__error);
    if (error) throw new Error(`Harness error (${browserName}): ${error}`);

    return page.evaluate(() => window.__results);
  }

  // -------------------------------------------------------------------------
  // Test 1: Model integrity, cold init, warm init
  // -------------------------------------------------------------------------
  test("WASM — model integrity and initialization timing", async ({ page, browserName }) => {
    test.setTimeout(300_000);
    const R = await loadResults(page, browserName);

    // SHA-256 and byte count must match the profile
    expect(R.sha256Match, "SHA-256 must match benchmark profile").toBe(true);
    expect(R.modelBytes, "byte count must match profile").toBe(FRONTIER_BYTES);

    // Cold download must have completed and be measurable
    expect(typeof R.coldDownloadMs).toBe("number");
    expect(R.coldDownloadMs as number).toBeGreaterThan(0);
    expect(R.coldDownloadMs as number, "download must finish in < 60s").toBeLessThan(60_000);

    // Cold init must succeed
    expect(typeof R.coldInitMs).toBe("number");
    expect(R.coldInitMs as number).toBeGreaterThan(0);
    expect(R.coldInitMs as number, "cold init must finish in < 30s").toBeLessThan(30_000);

    // Warm init (bytes already in memory) should not be dramatically slower
    expect(R.warmInitMs as number, "warm init must finish in < 30s").toBeLessThan(30_000);

    console.log(
      `[${browserName}] download=${R.coldDownloadMs}ms  cold_init=${R.coldInitMs}ms` +
      `  warm_init=${R.warmInitMs}ms  warmup=${R.warmupMs}ms`,
    );
  });

  // -------------------------------------------------------------------------
  // Test 2: Preprocessing parity vs Node.js benchmark
  // -------------------------------------------------------------------------
  test("WASM — preprocessing parity vs Node.js benchmark", async ({ page, browserName }) => {
    test.setTimeout(300_000);
    const R = await loadResults(page, browserName);
    const fixtures = R.fixtures as Array<Record<string, unknown>>;

    expect(fixtures, "fixtures array must be present").toBeDefined();
    expect(fixtures.length, "at least one fixture must run").toBeGreaterThan(0);

    // Chromium was measured against sharp directly; other engines use wider
    // sanity guards (see the tolerance notes in the file header).
    const isChromium = browserName === "chromium";
    const meanTolerance = isChromium ? LOGIT_TOLERANCE : SANITY_LOGIT_TOLERANCE;
    const regionTolerance = isChromium ? REGION_LOGIT_TOLERANCE : SANITY_REGION_LOGIT_TOLERANCE;
    const centerTolerance = isChromium ? CENTER_LOGIT_TOLERANCE : SANITY_CENTER_LOGIT_TOLERANCE;

    // Collect every fixture's drift BEFORE asserting so a failure reports the
    // full picture instead of stopping at the first fixture.
    const violations: string[] = [];
    for (const fix of fixtures) {
      if (fix.error) {
        // Log but don't fail: a missing image is a setup issue, not a parity failure
        console.warn(`[${browserName}] fixture ${fix.name} skipped: ${fix.error}`);
        continue;
      }

      if (fix.parity === "documented-drift") {
        // Alpha PNGs: Node sharp().removeAlpha() vs browser premultiplied-black
        // decoding is a known structural divergence (see file header). Assert
        // the model still produced usable numbers; log the drift for the record.
        const centerOk = Number.isFinite(fix.centerRawLogit as number);
        const multiOk = Number.isFinite(fix.multiRawLogit as number);
        expect(centerOk, `center logit must be finite for ${fix.name}`).toBe(true);
        expect(multiOk, `five-crop logit must be finite for ${fix.name}`).toBe(true);
        console.warn(
          `[${browserName}] ${fix.name} (alpha divergence, parity NOT asserted)  ` +
          `center: ${(fix.centerRawLogit as number).toFixed(4)} (ref ${(fix.centerRawLogitRef as number).toFixed(4)}, Δ${(fix.centerLogitDiff as number).toFixed(4)})  ` +
          `5-crop: ${(fix.multiRawLogit as number).toFixed(4)} (ref ${(fix.multiRawLogitRef as number).toFixed(4)}, Δ${(fix.multiLogitDiff as number).toFixed(4)})`,
        );
        continue;
      }

      const centerDiff = fix.centerLogitDiff as number;
      const multiDiff = fix.multiLogitDiff as number;
      const regionDiffs = fix.regionLogitDiffs as number[];
      const worstRegionDiff = Math.max(...regionDiffs);

      console.log(
        `[${browserName}] ${fix.name}  ` +
        `center: ${(fix.centerRawLogit as number).toFixed(4)} (ref ${(fix.centerRawLogitRef as number).toFixed(4)}, Δ${centerDiff.toFixed(4)})  ` +
        `5-crop: ${(fix.multiRawLogit as number).toFixed(4)} (ref ${(fix.multiRawLogitRef as number).toFixed(4)}, Δ${multiDiff.toFixed(4)})  ` +
        `worst-region-Δ${worstRegionDiff.toFixed(4)}  ` +
        `center=${fix.centerInferenceMs}ms  5-crop=${fix.fiveCropInferenceMs}ms`,
      );

      if (centerDiff >= centerTolerance) {
        violations.push(`${fix.name}: center-crop Δ${centerDiff.toFixed(4)} >= ${centerTolerance}`);
      }
      if (multiDiff >= meanTolerance) {
        violations.push(`${fix.name}: five-crop Δ${multiDiff.toFixed(4)} >= ${meanTolerance}`);
      }
      regionDiffs.forEach((diff, i) => {
        if (diff >= regionTolerance) {
          violations.push(`${fix.name}: region[${i}] Δ${diff.toFixed(4)} >= ${regionTolerance}`);
        }
      });
    }

    expect(
      violations,
      `opaque-fixture logit drift exceeded tolerance (${browserName}: mean ${meanTolerance}, region ${regionTolerance}, center ${centerTolerance}):\n  ${violations.join("\n  ")}`,
    ).toEqual([]);
  });

  // -------------------------------------------------------------------------
  // Test 3: Five-crop latency on real and synthetic images
  // -------------------------------------------------------------------------
  test("WASM — five-crop latency on real and synthetic images", async ({ page, browserName }) => {
    test.setTimeout(300_000);
    const R = await loadResults(page, browserName);
    const fixtures = R.fixtures as Array<Record<string, unknown>>;

    for (const fix of fixtures) {
      if (fix.error) continue;
      expect(fix.fiveCropInferenceMs as number).toBeGreaterThan(0);
      expect(fix.fiveCropInferenceMs as number, "five-crop must complete in < 60s").toBeLessThan(60_000);
    }

    expect(R.synthetic1024FiveCropMs as number).toBeGreaterThan(0);
    expect(R.synthetic1024FiveCropMs as number, "1024px five-crop must complete in < 60s").toBeLessThan(60_000);

    expect(R.large4000x3000CenterMs as number).toBeGreaterThan(0);
    expect(R.large4000x3000CenterMs as number, "4000×3000 center-crop must complete in < 30s").toBeLessThan(30_000);

    expect(R.repeatedInferenceConsistent as boolean, "repeated inference must produce identical logits").toBe(true);

    const latencies = fixtures
      .filter(f => !f.error && typeof f.fiveCropInferenceMs === "number")
      .map(f => f.fiveCropInferenceMs as number)
      .sort((a, b) => a - b);
    const p50 = latencies[Math.floor(latencies.length / 2)] ?? 0;

    console.log(
      `[${browserName}] 5-crop p50=${p50}ms  synthetic1024=${R.synthetic1024FiveCropMs}ms  large_4k_center=${R.large4000x3000CenterMs}ms`,
    );
  });

  // -------------------------------------------------------------------------
  // Test 4: Main-thread responsiveness and memory
  // -------------------------------------------------------------------------
  test("WASM — main-thread responsiveness and memory", async ({ page, browserName }) => {
    test.setTimeout(300_000);
    const R = await loadResults(page, browserName);

    // rAF must fire: confirms the event loop is not blocked during async inference
    expect(R.rafFiredDuringInference as boolean, "rAF must fire during inference await").toBe(true);

    if (typeof R.memoryBytes === "number" && R.memoryBytes !== null) {
      expect(R.memoryBytes as number).toBeGreaterThan(0);
      console.log(`[${browserName}] memory: ${Math.round((R.memoryBytes as number) / 1024 / 1024)} MiB`);
    } else {
      console.log(`[${browserName}] memory: not measurable (measureUserAgentSpecificMemory unavailable)`);
    }

    expect(R.sessionReleased as boolean, "session must be releasable").toBe(true);

    console.log(`[${browserName}] raf_during_inference=${R.rafFiredDuringInference}  session_released=${R.sessionReleased}`);
  });

  // -------------------------------------------------------------------------
  // Test 5: WebGPU availability (informational)
  // -------------------------------------------------------------------------
  test("WebGPU — availability recorded", async ({ page, browserName }) => {
    test.setTimeout(300_000);
    const R = await loadResults(page, browserName);

    expect(typeof R.webgpuAvailable).toBe("boolean");
    // Not a pass/fail: headless Chrome often has gpu=navigator but WebGPU
    // sessions may still fail. The result is informational for the report.
    console.log(`[${browserName}] webgpu_available=${R.webgpuAvailable}`);
  });
});

declare global {
  interface Window {
    __done: boolean;
    __error: string | null;
    __results: Record<string, unknown>;
  }
}
