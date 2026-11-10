/**
 * Batch 4D.9 — AI detector backend service (staging).
 *
 * Dedicated CPU-only microservice: Detectra three-region + Frontier center
 * ensemble, exactly the Batch 4D.7 production semantics. Preprocessing,
 * scoring and calibration are imported from the same modules the benchmark
 * harness and the browser worker use; nothing here re-implements model math.
 *
 * Security/privacy:
 *   - Shared-secret auth (x-sit-proxy-secret, sha256 + timingSafeEqual),
 *     mirroring background-service/api-gateway.mjs.
 *   - Upload caps (25 MB / 24 MP / 12,000px) validated server-side.
 *   - Bounded concurrency + bounded queue; overload is rejected fast (429/503)
 *     instead of risking OOM.
 *   - Per-request timeout; images live only in memory for the duration of one
 *     request; nothing is persisted; logs never contain image bytes.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ort from "onnxruntime-node";
import sharp from "sharp";
import {
  AI_DETECTOR_INPUT_SIZE,
  AI_DETECTOR_MAX_BYTES,
  AI_DETECTOR_MODEL_SHA256,
  FRONTIER_MODEL_SHA256,
  calibrateProbability,
  calibrateFrontierProbability,
  fuseEnsembleProbability,
  logitOf,
  sigmoid,
  assessProbability,
  validateDetectorDimensions,
} from "../lib/ai-detector.ts";
import { buildVariantTensors } from "../lib/ai-detector-benchmark.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const DETECTOR_MODEL_PATH = process.env.DETECTOR_MODEL_PATH ?? path.join(here, "models/detectra-v3-vits16-384.onnx");
const FRONTIER_MODEL_PATH = process.env.FRONTIER_MODEL_PATH ?? path.join(here, "models/frontier-community-forensics-2026-08.onnx");
const MAX_CONCURRENCY = clampInt(process.env.DETECTOR_MAX_CONCURRENCY, 1, 8, 1);
const QUEUE_LIMIT = clampInt(process.env.DETECTOR_QUEUE_LIMIT, 0, 64, 2);
const REQUEST_TIMEOUT_MS = clampInt(process.env.DETECTOR_REQUEST_TIMEOUT_MS, 2_000, 60_000, 15_000);
const PORT = Number(process.env.PORT ?? 8080);
const HOST = process.env.DETECTOR_HOST ?? "0.0.0.0";

function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isSafeInteger(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

const secret = process.env.DETECTOR_API_SECRET;
if (!secret || Buffer.byteLength(secret) < 32) throw new Error("DETECTOR_API_SECRET must be set to at least 32 bytes.");
const expectedSecret = createHash("sha256").update(secret).digest();
const securityHeaders = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
};

async function loadVerifiedModel(file, expectedSha256) {
  const bytes = await readFile(file);
  const digest = createHash("sha256").update(bytes).digest("hex");
  if (digest !== expectedSha256) throw new Error(`model_integrity_check_failed:${path.basename(file)}`);
  return bytes;
}

// ---------------------------------------------------------------------------
// Model loading: verified once at boot; readiness flips after success.
// ---------------------------------------------------------------------------
const detectraProfile = JSON.parse(await readFile(path.join(here, "detector-profiles/detectra-v3-vits16-384.json")));
const frontierProfile = JSON.parse(await readFile(path.join(here, "detector-profiles/frontier-community-forensics-2026-08.json")));
const bootT0 = performance.now();
const [detectraBytes, frontierBytes] = await Promise.all([
  loadVerifiedModel(DETECTOR_MODEL_PATH, AI_DETECTOR_MODEL_SHA256),
  loadVerifiedModel(FRONTIER_MODEL_PATH, FRONTIER_MODEL_SHA256),
]);
const detectraInitT0 = performance.now();
// Match the dedicated one-vCPU service; host-sized thread pools contend under its CPU quota.
const sessionOptions = { executionProviders: ["cpu"], graphOptimizationLevel: "all", intraOpNumThreads: 1, interOpNumThreads: 1 };
const detectra = await ort.InferenceSession.create(detectraBytes, sessionOptions);
const detectraInitMs = Math.round(performance.now() - detectraInitT0);
const frontierInitT0 = performance.now();
const frontier = await ort.InferenceSession.create(frontierBytes, sessionOptions);
const frontierInitMs = Math.round(performance.now() - frontierInitT0);
const bootMs = Math.round(performance.now() - bootT0);

const SIZE = AI_DETECTOR_INPUT_SIZE;
// Warmup: first inference on a fresh ORT session is several times slower
// (arena/JIT allocation). Pay that at boot, like the browser worker does.
const warmupTensor = new ort.Tensor("float32", new Float32Array(3 * SIZE * SIZE), [1, 3, SIZE, SIZE]);
await detectra.run({ [detectra.inputNames[0]]: warmupTensor });
await frontier.run({ [frontier.inputNames[0]]: warmupTensor });
const fiveCropVariant = detectraProfile.variants.find(v => v.name === "multi-crop");
const centerVariant = frontierProfile.variants.find(v => v.name === "center");
// Batch 4D.7 three-region view: [top-left, bottom-right, center] of regionOrder.
const D3_INDICES = [0, 3, 4];

async function detect(bytes) {
  const { data, info } = await sharp(bytes, { failOn: "error", limitInputPixels: 24_000_001 })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const resourceError = validateDetectorDimensions(bytes.byteLength, info.width, info.height);
  if (resourceError) {
    const error = new Error(resourceError);
    error.statusCode = 413;
    throw error;
  }
  const inferenceStarted = performance.now();
  const plan = buildVariantTensors(data, info.width, info.height, fiveCropVariant, detectraProfile);
  const regionLogits = [];
  for (const index of D3_INDICES) {
    const tensor = new ort.Tensor("float32", plan.tensors[index], [1, 3, SIZE, SIZE]);
    const output = await detectra.run({ [detectra.inputNames[0]]: tensor });
    regionLogits.push(Number(output[detectra.outputNames[0]].data[0]));
  }
  const detectraLogit = regionLogits.reduce((sum, value) => sum + value, 0) / regionLogits.length;
  const centerPlan = buildVariantTensors(data, info.width, info.height, centerVariant, frontierProfile);
  const frontierTensor = new ort.Tensor("float32", centerPlan.tensors[0], [1, 3, SIZE, SIZE]);
  const frontierOutput = await frontier.run({ [frontier.inputNames[0]]: frontierTensor });
  const frontierLogit = Number(frontierOutput[frontier.outputNames[0]].data[0]);
  const probabilityCalibrated = fuseEnsembleProbability(calibrateProbability(detectraLogit), calibrateFrontierProbability(frontierLogit));
  return {
    provider: "backend",
    inferenceMs: Math.round(performance.now() - inferenceStarted),
    format: info.format === "jpeg" ? "jpeg" : info.format === "webp" ? "webp" : "png",
    width: info.width,
    height: info.height,
    detectraLogit,
    detectraRegionLogits: regionLogits,
    frontierLogit,
    rawLogit: logitOf(probabilityCalibrated),
    probabilityRaw: fuseEnsembleProbability(sigmoid(detectraLogit), sigmoid(frontierLogit)),
    probabilityCalibrated,
    probabilityAi: probabilityCalibrated,
    assessment: assessProbability(probabilityCalibrated),
  };
}

// ---------------------------------------------------------------------------
// Bounded concurrency + bounded queue. Overload rejects fast.
// ---------------------------------------------------------------------------
let active = 0;
let queued = 0;
const queue = [];
function dispatch() {
  while (active < MAX_CONCURRENCY && queue.length > 0) {
    const job = queue.shift();
    queued -= 1;
    active += 1;
    job.run().then(job.resolve, job.reject).finally(() => {
      active -= 1;
      dispatch();
    });
  }
}
function withSlot(task) {
  return new Promise((resolve, reject) => {
    if (active < MAX_CONCURRENCY && queue.length === 0) {
      active += 1;
      task().then(resolve, reject).finally(() => {
        active -= 1;
        dispatch();
      });
      return;
    }
    if (queued >= QUEUE_LIMIT) {
      reject(Object.assign(new Error("detector_overloaded"), { statusCode: 429 }));
      return;
    }
    queued += 1;
    queue.push({ run: task, resolve, reject });
    dispatch();
  });
}

let reading = 0;
const stats = { served: 0, rejected: 0, peakActive: 0, peakQueued: 0, errors: 0 };
setInterval(() => {
  stats.peakActive = Math.max(stats.peakActive, active);
  stats.peakQueued = Math.max(stats.peakQueued, queued);
}, 100).unref();
setInterval(() => {
  console.log(JSON.stringify({
    event: "detector_stats",
    rssMb: Math.round(process.memoryUsage.rss() / 1e6),
    active,
    queued,
    ...stats,
  }));
}, 30_000).unref();

function deny(response, status, code, message) {
  response.writeHead(status, securityHeaders);
  response.end(JSON.stringify({ error: { code, message } }));
}

function readBody(request, limit) {
  return new Promise((resolve, reject) => {
    const declared = Number(request.headers["content-length"]);
    if (Number.isFinite(declared) && declared > limit) {
      reject(Object.assign(new Error("upload_too_large"), { statusCode: 413 }));
      request.resume();
      return;
    }
    const chunks = [];
    let received = 0;
    request.on("data", chunk => {
      received += chunk.length;
      if (received > limit) {
        reject(Object.assign(new Error("upload_too_large"), { statusCode: 413 }));
        request.destroy();
        return;
      }
      chunks.push(chunk);
    });
    request.on("end", () => resolve(Buffer.concat(chunks)));
    request.once("error", reject);
  });
}

const server = createServer((request, response) => {
  const started = performance.now();
  const url = new URL(request.url ?? "/", "http://detector.local");
  if (request.method === "GET" && url.pathname === "/health") {
    response.writeHead(200, { "Content-Type": "text/plain" }).end("ok");
    return;
  }
  if (request.method === "GET" && url.pathname === "/ready") {
    response.writeHead(200, securityHeaders).end(JSON.stringify({ ready: true, bootMs, detectraInitMs, frontierInitMs, maxConcurrency: MAX_CONCURRENCY, queueLimit: QUEUE_LIMIT }));
    return;
  }
  if (request.method !== "POST" || url.pathname !== "/detect") {
    deny(response, 404, "not_found", "Unknown detector endpoint.");
    return;
  }
  const supplied = request.headers["x-sit-proxy-secret"];
  if (typeof supplied !== "string" || supplied.length < 32 || !timingSafeEqual(expectedSecret, createHash("sha256").update(supplied).digest())) {
    stats.rejected += 1;
    deny(response, 403, "origin_forbidden", "This endpoint requires the site gateway.");
    return;
  }
  const log = status => console.log(JSON.stringify({
    event: "detector_request",
    status,
    wallMs: Math.round(performance.now() - started),
    uploadBytes: Number(request.headers["content-length"]) || 0,
    active,
    queued,
  }));
  if (reading + active + queued >= MAX_CONCURRENCY + QUEUE_LIMIT) {
    deny(response, 429, "detector_overloaded", "The detector is busy.");
    return;
  }
  reading += 1;
  readBody(request, AI_DETECTOR_MAX_BYTES).finally(() => { reading -= 1; }).then(bytes => {
    if (!bytes.length) throw Object.assign(new Error("empty_upload"), { statusCode: 400 });
    const timeout = new Promise((_, reject) => {
      const timer = setTimeout(() => reject(Object.assign(new Error("detector_timeout"), { statusCode: 504 })), REQUEST_TIMEOUT_MS);
      timer.unref?.();
    });
    return Promise.race([
      withSlot(() => sharp(bytes, { failOn: "none" }).metadata().then(meta => {
        if (!meta.width || !meta.height) throw Object.assign(new Error("unsupported_image"), { statusCode: 400 });
        return detect(bytes);
      })),
      timeout,
    ]);
  }).then(result => {
    stats.served += 1;
    response.writeHead(200, securityHeaders);
    response.end(JSON.stringify(result));
    log(200);
  }, error => {
    stats.errors += 1;
    const message = String(error?.message ?? "detector_failed");
    const status = error?.statusCode
      ?? (/too large|dimensions|12,000|24-megapixel/.test(message) ? 413
        : /unsupported image|Input buffer|premature end|corrupt/.test(message) ? 400
        : 500);
    if (status >= 500) console.log(JSON.stringify({ event: "detector_error", code: String(error?.message ?? "unknown").slice(0, 120) }));
    deny(response, status, String(error?.message ?? "detector_failed").replace(/[^a-z0-9_ ]/gi, "").slice(0, 80) || "detector_failed", "The image could not be analyzed.");
    log(status);
  });
});

server.requestTimeout = 30_000;
server.headersTimeout = 10_000;
server.listen(PORT, HOST, () => {
  console.log(JSON.stringify({ event: "detector_listening", port: PORT, bootMs, maxConcurrency: MAX_CONCURRENCY, queueLimit: QUEUE_LIMIT }));
});
