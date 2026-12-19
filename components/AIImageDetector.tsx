import { useEffect, useMemo, useRef, useState } from "react";
import type { ToolDefinition } from "@/lib/tools";
import { editorText } from "@/lib/i18n/french-editor";
import { captureAnalyticsEvent, createAnalyticsId, getToolAnalyticsContext } from "@/lib/analytics";
import { AI_DETECTOR_MODEL_VERSION } from "@/lib/ai-detector";
import { validateDetectorDimensions } from "@/lib/ai-detector";
import type { DetectorResult } from "@/lib/ai-detector";
import { inspectImageMetadata } from "@/lib/image-metadata";

type Stage = "empty" | "loading" | "ready";
type WorkerReply =
  | { type: "progress"; requestId: string; phase: "model" | "decode" | "inference"; progress: number; provider?: "webgpu" | "wasm" | "backend" }
  | { type: "result"; requestId: string; result: DetectorResult }
  | { type: "error"; requestId: string; message: string }
  | { type: "cancelled"; requestId: string };

const assessmentCopy = {
  "ai-like": { title: "More consistent with AI-generated imagery", fr: "Plus cohérent avec une imagerie générée par IA", tone: "border-[#d9c7c2] bg-[#fbf2ef] text-[#7d3e35]" },
  "real-like": { title: "More consistent with a camera or human-made image", fr: "Plus cohérent avec une photo ou une création humaine", tone: "border-[#c9ddd7] bg-[#eef7f3] text-[#236052]" },
  inconclusive: { title: "Inconclusive signal", fr: "Signal non concluant", tone: "border-[#d8d9cf] bg-[#f7f7f0] text-[#5b604f]" },
} as const;

export function AIImageDetector({ task, locale = "en" }: { task: ToolDefinition; locale?: string }) {
  const tx = (text: string) => editorText(locale, text);
  const [stage, setStage] = useState<Stage>("empty");
  const [progress, setProgress] = useState(0);
  const [phase, setPhase] = useState<"model" | "decode" | "inference" | "">("");
  const [provider, setProvider] = useState<"webgpu" | "wasm" | "backend" | null>(null);
  const [result, setResult] = useState<DetectorResult | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const workerRef = useRef<Worker | null>(null);
  const requestId = useRef("");
  const previewRef = useRef<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const context = useMemo(() => getToolAnalyticsContext(task), [task]);

  useEffect(() => {
    if (context) captureAnalyticsEvent("tool_viewed", context);
    return () => {
      workerRef.current?.terminate();
      workerRef.current = null;
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    };
  }, [context]);

  function reset() {
    if (requestId.current) workerRef.current?.postMessage({ type: "cancel", requestId: requestId.current });
    workerRef.current?.terminate();
    workerRef.current = null;
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    setStage("empty");
    setProgress(0);
    setPhase("");
    setProvider(null);
    setResult(null);
    setPreview(null);
    setError(null);
    setDragging(false);
  }

  async function choose(files: FileList | File[]) {
    reset();
    if (files.length !== 1) {
      setError(tx("Choose one JPG, PNG or WebP image at a time."));
      return;
    }
    const file = files[0];
    if (!file.size) {
      setError(tx("This file is empty. Choose another image."));
      return;
    }
    try {
      const inspection = inspectImageMetadata(new Uint8Array(await file.arrayBuffer()));
      const safetyError = validateDetectorDimensions(file.size, inspection.width, inspection.height);
      if (safetyError) {
        setError(safetyError);
        return;
      }
    } catch (validationError) {
      setError(validationError instanceof Error ? validationError.message : tx("This image could not be validated."));
      return;
    }
    const id = createAnalyticsId();
    requestId.current = id;
    setStage("loading");
    captureAnalyticsEvent("upload_started", { ...context, task_attempt_id: id, processing_mode: "server" });
    captureAnalyticsEvent("file_uploaded", { ...context, task_attempt_id: id, input_format: file.type || "unknown", processing_mode: "server", result: "success" });
    let worker: Worker;
    try {
      worker = new Worker(new URL("../lib/ai-detector.worker.ts", import.meta.url), { type: "module" });
    } catch {
      setStage("empty");
      setError(tx("This browser could not start the detector. Try the latest Chrome, Edge, Safari or Firefox."));
      return;
    }
    workerRef.current = worker;
    worker.onerror = event => {
      event.preventDefault();
      if (workerRef.current === worker) {
        setStage("empty");
        setError(tx("The detector stopped unexpectedly. Choose the image again."));
      }
    };
    worker.onmessage = (event: MessageEvent<WorkerReply>) => {
      if (workerRef.current !== worker || event.data.requestId !== id) return;
      if (event.data.type === "progress") {
        setProgress(Math.round(event.data.progress));
        setPhase(event.data.phase);
        if (event.data.provider) setProvider(event.data.provider);
      } else if (event.data.type === "result") {
        const url = URL.createObjectURL(file);
        previewRef.current = url;
        setPreview(url);
        setResult(event.data.result);
        setProvider(event.data.result.provider);
        setProgress(100);
        setStage("ready");
        captureAnalyticsEvent("image_loaded", { ...context, task_attempt_id: id, input_format: event.data.result.format, processing_mode: event.data.result.provider === "backend" ? "server" : "client", result: "success" });
      } else if (event.data.type === "error") {
        setStage("empty");
        const message = event.data.message;
        if (/no available backend|webassembly|compileerror|runtimeerror|content security policy/i.test(message)) {
          setError(locale === "fr"
            ? "Le détecteur ne peut pas démarrer dans ce navigateur. Essayez une version récente de Chrome, Firefox, Safari ou Edge."
            : "The detector could not start in this browser. Try a recent version of Chrome, Firefox, Safari or Edge.");
        } else if (/failed to fetch|networkerror|load failed/i.test(message)) {
          setError(locale === "fr"
            ? "Impossible de charger le détecteur. Vérifiez votre connexion Internet et réessayez."
            : "The detector could not load. Check your internet connection and try again.");
        } else {
          setError(tx(message));
        }
        captureAnalyticsEvent("upload_failed", { ...context, task_attempt_id: id, processing_mode: "server", failure_category: "invalid_image", result: "failure" });
      } else {
        setStage("empty");
        setError(tx("Detection canceled."));
      }
    };
    worker.postMessage({ type: "analyze", requestId: id, file });
  }

  const assessment = result ? assessmentCopy[result.assessment] : null;
  const busy = stage === "loading";
  return (
    <section
      aria-label={tx("AI image detector")}
      className="bg-white"
      onDragOver={event => { event.preventDefault(); if (!busy) setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={event => { event.preventDefault(); setDragging(false); if (!busy) choose(event.dataTransfer.files); }}
    >
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" aria-label={tx("Choose an image")} className="sr-only" onChange={event => { const files = event.currentTarget.files; if (files?.length) choose(files); event.currentTarget.value = ""; }} />
      {result && preview && assessment ? (
        <div className="grid gap-6 p-5 sm:p-8 md:grid-cols-2 md:items-start">
          <div className="flex min-w-0 items-center justify-center bg-[var(--sit-paper)] p-3"><img src={preview} alt={tx("Image analyzed by the detector")} className="max-h-80 max-w-full object-contain" /></div>
          <div className="min-w-0">
            <h2 className={`border px-4 py-3 text-lg font-semibold ${assessment.tone}`}>{locale === "fr" && assessment.fr ? assessment.fr : assessment.title}</h2>
            <p className="mt-4 text-4xl font-semibold tracking-[-0.04em]">{Math.round(result.probabilityAi * 100)}%</p>
            <p className="mt-1 text-sm text-[var(--sit-muted)]">{tx("Estimated chance the image looks AI-generated")}</p>
            <dl className="mt-5 grid grid-cols-2 gap-3 border-t border-[var(--sit-line)] pt-4 text-sm">
              <div><dt className="text-xs font-semibold text-[var(--sit-muted)]">{tx("Inference")}</dt><dd>{result.inferenceMs} ms</dd></div>
              <div><dt className="text-xs font-semibold text-[var(--sit-muted)]">{tx("Runtime")}</dt><dd>{result.provider === "webgpu" ? "WebGPU" : result.provider === "backend" ? tx("Cloud inference") : tx("WASM fallback")}</dd></div>
              <div><dt className="text-xs font-semibold text-[var(--sit-muted)]">{tx("Image")}</dt><dd>{result.width} × {result.height} px</dd></div>
              <div><dt className="text-xs font-semibold text-[var(--sit-muted)]">{tx("Format")}</dt><dd>{result.format === "jpeg" ? "JPG" : result.format.toUpperCase()}</dd></div>
              <div><dt className="text-xs font-semibold text-[var(--sit-muted)]">{tx("Raw model output")}</dt><dd>{Math.round(result.probabilityRaw * 100)}% · logit {result.rawLogit.toFixed(2)}</dd></div>
            </dl>
            <p className="mt-5 text-sm leading-6 text-[var(--sit-muted)]">{tx("This is a probabilistic pixel signal, not proof of who created an image. Cropping, resizing, compression, editing, new generators and human artwork can change the result. Do not use it as the sole basis for a consequential decision.")}</p>
            <p className="mt-3 text-xs leading-5 text-[var(--sit-muted)]">{tx("Model:")} {AI_DETECTOR_MODEL_VERSION}. {tx("Missing provenance is not evidence of AI generation.")}</p>
            <button type="button" onClick={reset} className="mt-4 min-h-11 text-sm text-[var(--sit-muted)] underline underline-offset-4">{tx("Analyze another image")}</button>
          </div>
        </div>
      ) : (
        <div className="flex min-h-[320px] flex-col items-center justify-center p-5 text-center sm:min-h-[400px] sm:p-8">
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="mb-4 h-10 w-10 text-[#0f766e]"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
          <h2 data-upload-heading className="text-xl font-semibold sm:text-2xl">{busy ? tx("Analyzing your image…") : dragging ? tx("Drop your image here") : tx(task.uploadHeading ?? "")}</h2>
          <p className="mt-3 max-w-lg text-sm leading-6 text-[var(--sit-muted)]">{tx("JPG, PNG or WebP. We check your image on our server when available, with browser processing as a fallback.")}</p>
          {busy && <div className="mt-6 w-full max-w-sm"><div className="h-2 overflow-hidden rounded-full bg-[#e6e8e1]"><div className="h-full bg-[var(--sit-accent)] transition-[width]" style={{ width: `${progress}%` }} /></div><p role="status" className="mt-2 text-xs text-[var(--sit-muted)]">{phase === "model" ? tx(`Loading detector model (${progress}%)`) : phase === "decode" ? tx("Preparing pixels locally") : tx("Running neural inference")}{provider ? ` · ${provider === "webgpu" ? "WebGPU" : "WASM"}` : ""}</p></div>}
          <button type="button" disabled={busy} onClick={() => input.current?.click()} className="mt-6 inline-flex min-h-11 items-center justify-center bg-[var(--sit-accent)] px-6 py-3 text-sm font-semibold text-white hover:bg-[var(--sit-accent-hover)] disabled:opacity-60 focus-visible:ring-2 focus-visible:ring-[#4264d8] focus-visible:ring-offset-2">{busy ? tx("Analyzing…") : tx("Select image")}</button>
          {busy && <button type="button" onClick={reset} className="mt-2 min-h-11 text-sm underline underline-offset-4">Cancel</button>}
          <p className="mt-4 text-xs text-[var(--sit-muted)]">{tx("Server checks process your image in memory without saving it. Browser checks download and cache the models. Image contents are never sent to analytics.")}</p>
          {error && <p role="alert" className="mt-4 max-w-md text-sm leading-6 text-[#a33b33]">{error}</p>}
        </div>
      )}
      <noscript><p className="p-5 text-sm">{tx("Enable JavaScript to use the image detector.")}</p></noscript>
    </section>
  );
}
