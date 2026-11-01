import type * as ort from "onnxruntime-web";
import {
  AI_DETECTOR_INPUT_SIZE,
  calibrateProbability,
  AI_DETECTOR_MODEL_BYTES,
  AI_DETECTOR_MODEL_SHA256,
  AI_DETECTOR_MODEL_SOURCE,
  AI_DETECTOR_MODEL_URL,
  assessProbability,
  getDetectorCropPlan,
  rgbPixelsToTensorData,
  sigmoid,
  validateDetectorDimensions,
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

async function readBytes(response: Response, requestId: string, signal: AbortSignal): Promise<ArrayBuffer> {
  if (!response.ok || !response.body) throw new Error("The detector model could not be downloaded.");
  const total = Number(response.headers.get("content-length")) || AI_DETECTOR_MODEL_BYTES;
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

async function loadModel(requestId: string, signal: AbortSignal): Promise<{ session: ort.InferenceSession; provider: DetectorProvider }> {
  if (session && provider) return { session, provider };

  const cache = typeof caches === "undefined" ? null : await caches.open("safeimagetools-ai-detector-v1");
  let response = cache ? await cache.match(AI_DETECTOR_MODEL_URL) : undefined;
  let modelBytes: ArrayBuffer;
  if (response) {
    modelBytes = await readBytes(response, requestId, signal);
  } else {
    response = await fetch(AI_DETECTOR_MODEL_URL, { mode: "cors", credentials: "omit", cache: "no-store", signal });
    if (response.status === 404 && /^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
      response = await fetch(AI_DETECTOR_MODEL_SOURCE, { mode: "cors", credentials: "omit", cache: "no-store", signal });
    }
    modelBytes = await readBytes(response, requestId, signal);
    if (cache) await cache.put(AI_DETECTOR_MODEL_URL, new Response(modelBytes.slice(0), { headers: { "content-type": "application/octet-stream" } }));
  }
  if (await sha256(modelBytes) !== AI_DETECTOR_MODEL_SHA256) {
    throw new Error("The detector model failed its integrity check. Try again later.");
  }
  throwIfAborted(signal);

  if ("gpu" in navigator) {
    try {
      const webgpuRuntime = await import("onnxruntime-web/webgpu");
      session = await webgpuRuntime.InferenceSession.create(modelBytes, {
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
    session = await runtime.InferenceSession.create(modelBytes, {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    });
    provider = "wasm";
  }
  if (!session || !provider) throw new Error("The detector runtime could not be initialized.");
  const warmupInput = new runtime!.Tensor(
    "float32",
    new Float32Array(3 * AI_DETECTOR_INPUT_SIZE * AI_DETECTOR_INPUT_SIZE),
    [1, 3, AI_DETECTOR_INPUT_SIZE, AI_DETECTOR_INPUT_SIZE],
  );
  await session.run({ [session.inputNames[0]]: warmupInput });
  throwIfAborted(signal);
  return { session, provider };
}

async function analyze(requestId: string, file: File, signal: AbortSignal) {
  const inspection = inspectImageMetadata(new Uint8Array(await file.arrayBuffer()));
  const resourceError = validateDetectorDimensions(file.size, inspection.width, inspection.height);
  if (resourceError) throw new Error(resourceError);
  throwIfAborted(signal);

  const loaded = await loadModel(requestId, signal);
  reply({ type: "progress", requestId, phase: "decode", progress: 65, provider: loaded.provider });
  const bitmap = await createImageBitmap(file, { colorSpaceConversion: "none", imageOrientation: "none" });
  const plan = getDetectorCropPlan(bitmap.width, bitmap.height);
  const resizeCanvas = new OffscreenCanvas(plan.width, plan.height);
  const resizeContext = resizeCanvas.getContext("2d", { willReadFrequently: true });
  if (!resizeContext) {
    bitmap.close();
    throw new Error("Your browser could not prepare this image for detection.");
  }
  resizeContext.imageSmoothingEnabled = true;
  resizeContext.imageSmoothingQuality = "high";
  resizeContext.drawImage(bitmap, 0, 0, plan.width, plan.height);
  const pixels = resizeContext.getImageData(plan.left, plan.top, AI_DETECTOR_INPUT_SIZE, AI_DETECTOR_INPUT_SIZE).data;
  bitmap.close();
  resizeCanvas.width = 0;
  throwIfAborted(signal);

  if (!runtime) throw new Error("The detector runtime could not be initialized.");
  const input = new runtime.Tensor("float32", rgbPixelsToTensorData(pixels, AI_DETECTOR_INPUT_SIZE, AI_DETECTOR_INPUT_SIZE), [1, 3, AI_DETECTOR_INPUT_SIZE, AI_DETECTOR_INPUT_SIZE]);
  reply({ type: "progress", requestId, phase: "inference", progress: 75, provider: loaded.provider });
  const started = performance.now();
  const output = await loaded.session.run({ [loaded.session.inputNames[0]]: input });
  const inferenceMs = Math.round(performance.now() - started);
  const rawLogit = Number(output[loaded.session.outputNames[0]].data[0]);
  const probabilityRaw = sigmoid(rawLogit);
  const probabilityCalibrated = calibrateProbability(rawLogit);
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
