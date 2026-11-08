import type * as ort from "onnxruntime-web";
import {
  AI_DETECTOR_INPUT_SIZE,
  calibrateProbability,
  calibrateFrontierProbability,
  fuseEnsembleProbability,
  logitOf,
  AI_DETECTOR_MODEL_BYTES,
  AI_DETECTOR_MODEL_SHA256,
  AI_DETECTOR_MODEL_SOURCE,
  AI_DETECTOR_MODEL_URL,
  FRONTIER_MODEL_BYTES,
  FRONTIER_MODEL_SHA256,
  FRONTIER_MODEL_SOURCE,
  FRONTIER_MODEL_URL,
  assessProbability,
  getDetectorCropPlan,
  getDetectorThreeRegionPlan,
  rgbPixelsToTensorData,
  sigmoid,
  validateDetectorDimensions,
  parseBackendDetectorResult,
  type DetectorProvider,
} from "./ai-detector";
import { inspectImageMetadata } from "./image-metadata";

type Request =
  | { type: "analyze"; requestId: string; file: File }
  | { type: "cancel"; requestId: string };

type Reply =
  | { type: "progress"; requestId: string; phase: "model" | "decode" | "inference"; progress: number; provider?: DetectorProvider }
  | { type: "result"; requestId: string; result: { rawLogit: number; probabilityRaw: number; probabilityCalibrated: number; probabilityAi: number; assessment: ReturnType<typeof assessProbability>; provider: DetectorProvider; inferenceMs: number; width: number; height: number; format: "jpeg" | "png" | "webp" } }
  | { type: "error"; requestId: string; message: string }
  | { type: "cancelled"; requestId: string };

let session: ort.InferenceSession | null = null;
let frontierSession: ort.InferenceSession | null = null;
let provider: DetectorProvider | null = null;
let runtime: typeof import("onnxruntime-web") | null = null;
let activeRequest: { id: string; controller: AbortController } | null = null;

function reply(message: Reply) {
  self.postMessage(message);
}

function throwIfAborted(signal: AbortSignal) {
  if (signal.aborted) throw new DOMException("Detection was canceled.", "AbortError");
}

async function sha256(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function readBytes(response: Response, requestId: string, signal: AbortSignal, expectedBytes: number): Promise<ArrayBuffer> {
  if (!response.ok || !response.body) throw new Error("The detector model could not be downloaded.");
  const total = Number(response.headers.get("content-length")) || expectedBytes;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let received = 0;
  while (true) {
    throwIfAborted(signal);
    const chunk = await reader.read();
    if (chunk.done) break;
    if (chunk.value) {
      chunks.push(chunk.value);
      received += chunk.value.byteLength;
      reply({ type: "progress", requestId, phase: "model", progress: Math.min(60, received / total * 60) });
    }
  }
  const bytes = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes.buffer;
}

async function loadModel(requestId: string, signal: AbortSignal): Promise<{ session: ort.InferenceSession; frontierSession: ort.InferenceSession; provider: DetectorProvider }> {
  if (session && frontierSession && provider) return { session, frontierSession, provider };

  const cache = typeof caches === "undefined" ? null : await caches.open("safeimagetools-ai-detector-v1");
  async function fetchModel(url: string, source: string, expectedSha: string, expectedBytes: number): Promise<ArrayBuffer> {
    let response = cache ? await cache.match(url) : undefined;
    let modelBytes: ArrayBuffer;
    if (response) {
      modelBytes = await readBytes(response, requestId, signal, expectedBytes);
    } else {
      response = await fetch(url, { mode: "cors", credentials: "omit", cache: "no-store", signal });
      if (response.status === 404 && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
        response = await fetch(source, { mode: "cors", credentials: "omit", cache: "no-store", signal });
      }
      modelBytes = await readBytes(response, requestId, signal, expectedBytes);
      if (cache) await cache.put(url, new Response(modelBytes.slice(0), { headers: { "content-type": "application/octet-stream" } }));
    }
    if (await sha256(modelBytes) !== expectedSha) {
      throw new Error("The detector model failed its integrity check. Try again later.");
    }
    return modelBytes;
  }

  const detectraBytes = await fetchModel(AI_DETECTOR_MODEL_URL, AI_DETECTOR_MODEL_SOURCE, AI_DETECTOR_MODEL_SHA256, AI_DETECTOR_MODEL_BYTES);
  const frontierBytes = await fetchModel(FRONTIER_MODEL_URL, FRONTIER_MODEL_SOURCE, FRONTIER_MODEL_SHA256, FRONTIER_MODEL_BYTES);
  throwIfAborted(signal);

  if ("gpu" in navigator) {
    try {
      const webgpuRuntime = await import("onnxruntime-web/webgpu");
      session = await webgpuRuntime.InferenceSession.create(detectraBytes, {
        executionProviders: ["webgpu"],
        graphOptimizationLevel: "all",
      });
      runtime = webgpuRuntime;
      provider = "webgpu";
    } catch {
      session = null;
      runtime = null;
      provider = null;
    }
  }
  if (!session) {
    const wasmRuntime = await import("onnxruntime-web/wasm");
    runtime = wasmRuntime;
    runtime!.env.wasm.numThreads = 1;
    runtime!.env.wasm.proxy = false;
    session = await runtime.InferenceSession.create(detectraBytes, {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    });
    provider = "wasm";
  }
  if (!frontierSession) {
    frontierSession = await runtime!.InferenceSession.create(frontierBytes, {
      executionProviders: [provider === "webgpu" ? "webgpu" : "wasm"],
      graphOptimizationLevel: "all",
    });
  }
  if (!session || !frontierSession || !provider) throw new Error("The detector runtime could not be initialized.");
  const warmupInput = new runtime!.Tensor(
    "float32",
    new Float32Array(3 * AI_DETECTOR_INPUT_SIZE * AI_DETECTOR_INPUT_SIZE),
    [1, 3, AI_DETECTOR_INPUT_SIZE, AI_DETECTOR_INPUT_SIZE],
  );
  await session.run({ [session.inputNames[0]]: warmupInput });
  await frontierSession.run({ [frontierSession.inputNames[0]]: warmupInput });
  throwIfAborted(signal);
  return { session, frontierSession, provider };
}

async function analyze(requestId: string, file: File, signal: AbortSignal) {
  const inspection = inspectImageMetadata(new Uint8Array(await file.arrayBuffer()));
  const resourceError = validateDetectorDimensions(file.size, inspection.width, inspection.height);
  if (resourceError) throw new Error(resourceError);
  throwIfAborted(signal);

  // Batch 4D.9: try the authenticated detector backend first (staging). Any
  // failure — network, 4xx/5xx, malformed payload — falls back to the existing
  // local WASM inference below. Scoring semantics are identical on both paths.
  try {
    const response = await fetch("/api/ai-detector/detect", {
      method: "POST",
      body: file,
      credentials: "omit",
      cache: "no-store",
      signal: AbortSignal.any([AbortSignal.timeout(30_000), signal]),
    });
    if (response.ok) {
      const parsed = parseBackendDetectorResult(await response.json());
      if (parsed) {
        reply({ type: "result", requestId, result: parsed });
        return;
      }
    }
  } catch {
    // Backend unavailable -> local inference fallback.
  }

  const loaded = await loadModel(requestId, signal);
  reply({ type: "progress", requestId, phase: "decode", progress: 65, provider: loaded.provider });
  const bitmap = await createImageBitmap(file, { colorSpaceConversion: "none", imageOrientation: "none" });

  function regionTensor(draw: (context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D) => void): Float32Array {
    const canvas = new OffscreenCanvas(AI_DETECTOR_INPUT_SIZE, AI_DETECTOR_INPUT_SIZE);
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) throw new Error("Your browser could not prepare this image for detection.");
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    draw(context);
    const data = context.getImageData(0, 0, AI_DETECTOR_INPUT_SIZE, AI_DETECTOR_INPUT_SIZE).data;
    return rgbPixelsToTensorData(data, AI_DETECTOR_INPUT_SIZE, AI_DETECTOR_INPUT_SIZE);
  }

  if (!runtime) throw new Error("The detector runtime could not be initialized.");
  const tensorShape = [1, 3, AI_DETECTOR_INPUT_SIZE, AI_DETECTOR_INPUT_SIZE] as const;
  reply({ type: "progress", requestId, phase: "inference", progress: 75, provider: loaded.provider });
  const started = performance.now();

  // Detectra: three regions (TL/BR diagonal + center) from the original decoded
  // image, mean of raw logits. Batch 4D.7: identical accuracy to five regions on
  // every measured set, 33% less inference work.
  const detectraLogits: number[] = [];
  for (const region of getDetectorThreeRegionPlan(bitmap.width, bitmap.height)) {
    const tensorData = regionTensor(context => context.drawImage(bitmap, region.left, region.top, region.size, region.size, 0, 0, AI_DETECTOR_INPUT_SIZE, AI_DETECTOR_INPUT_SIZE));
    const tensor = new runtime.Tensor("float32", tensorData, tensorShape as unknown as number[]);
    const output = await loaded.session.run({ [loaded.session.inputNames[0]]: tensor });
    detectraLogits.push(Number(output[loaded.session.outputNames[0]].data[0]));
    throwIfAborted(signal);
  }
  const detectraRawLogit = detectraLogits.reduce((sum, value) => sum + value, 0) / detectraLogits.length;

  // Frontier: center crop under the same 440px shortest-edge plan.
  const plan = getDetectorCropPlan(bitmap.width, bitmap.height);
  const frontierTensorData = (() => {
    const resizeCanvas = new OffscreenCanvas(plan.width, plan.height);
    const resizeContext = resizeCanvas.getContext("2d", { willReadFrequently: true });
    if (!resizeContext) throw new Error("Your browser could not prepare this image for detection.");
    resizeContext.imageSmoothingEnabled = true;
    resizeContext.imageSmoothingQuality = "high";
    resizeContext.drawImage(bitmap, 0, 0, plan.width, plan.height);
    const pixels = resizeContext.getImageData(plan.left, plan.top, AI_DETECTOR_INPUT_SIZE, AI_DETECTOR_INPUT_SIZE).data;
    resizeCanvas.width = 0;
    return rgbPixelsToTensorData(pixels, AI_DETECTOR_INPUT_SIZE, AI_DETECTOR_INPUT_SIZE);
  })();
  const frontierTensor = new runtime.Tensor("float32", frontierTensorData, tensorShape as unknown as number[]);
  const frontierOutput = await loaded.frontierSession.run({ [loaded.frontierSession.inputNames[0]]: frontierTensor });
  const frontierRawLogit = Number(frontierOutput[loaded.frontierSession.outputNames[0]].data[0]);

  bitmap.close();
  const inferenceMs = Math.round(performance.now() - started);

  const detectraCalibrated = calibrateProbability(detectraRawLogit);
  const frontierCalibrated = calibrateFrontierProbability(frontierRawLogit);
  const probabilityCalibrated = fuseEnsembleProbability(detectraCalibrated, frontierCalibrated);
  const probabilityRaw = fuseEnsembleProbability(sigmoid(detectraRawLogit), sigmoid(frontierRawLogit));
  const rawLogit = logitOf(probabilityCalibrated);
  reply({
    type: "result",
    requestId,
    result: {
      rawLogit,
      probabilityRaw,
      probabilityCalibrated,
      probabilityAi: probabilityCalibrated,
      assessment: assessProbability(probabilityCalibrated),
      provider: loaded.provider,
      inferenceMs,
      width: inspection.width,
      height: inspection.height,
      format: inspection.format,
    },
  });
}

self.onmessage = event => {
  const message = event.data as Request;
  if (message.type === "cancel") {
    if (activeRequest?.id === message.requestId) activeRequest.controller.abort();
    return;
  }
  activeRequest?.controller.abort();
  const controller = new AbortController();
  activeRequest = { id: message.requestId, controller };
  void analyze(message.requestId, message.file, controller.signal).catch(error => {
    if (error instanceof DOMException && error.name === "AbortError") {
      reply({ type: "cancelled", requestId: message.requestId });
    } else {
      reply({ type: "error", requestId: message.requestId, message: error instanceof Error ? error.message : "The image could not be analyzed." });
    }
  }).finally(() => {
    if (activeRequest?.id === message.requestId) activeRequest = null;
  });
};
