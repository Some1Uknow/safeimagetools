import type { AnalyticsEvent, AnalyticsProperties, ToolAnalyticsContext } from "./analytics";
import type { HeicDiagnosticProperties } from "./heic-validation";

type AnalyticsTrack = (event: AnalyticsEvent, properties: AnalyticsProperties, immediate?: boolean) => unknown;

interface HeicAnalyticsFlowOptions {
  context?: ToolAnalyticsContext;
  taskAttemptId: string;
  exportId: string;
  diagnostics: HeicDiagnosticProperties;
  track: AnalyticsTrack;
}

export interface HeicAnalyticsResult {
  decoderPath: "native_browser" | "libheif_worker";
  outputBytes: number;
  outputWidth: number;
  outputHeight: number;
}

/** Emits one ordered lifecycle for one HEIC attempt, preserving its stable IDs. */
export class HeicAnalyticsFlow {
  private readonly base: AnalyticsProperties;
  private readonly track: AnalyticsTrack;
  private readonly context?: ToolAnalyticsContext;
  private started = false;
  private hasUploaded = false;
  private imageLoaded = false;
  private exportStarted = false;
  private completed = false;
  private settled = false;
  private downloadClickIndex = 0;

  constructor(options: HeicAnalyticsFlowOptions) {
    this.context = options.context;
    this.track = options.track;
    this.base = {
      ...(options.context ?? {}),
      task_attempt_id: options.taskAttemptId,
      export_id: options.exportId,
      input_format: "heic",
      output_format: "jpeg",
      ...options.diagnostics,
    };
  }

  start() {
    if (this.started || !this.context) return;
    this.started = true;
    this.emit("upload_started", {
      validation_stage: "file_selected",
      normalized_error_code: "none",
      conversion_outcome: "in_progress",
    }, true);
  }

  uploaded() {
    if (!this.started || this.settled || this.hasUploaded || !this.context) return;
    this.hasUploaded = true;
    this.emit("file_uploaded", {
      validation_stage: "file_selected",
      normalized_error_code: "none",
      conversion_outcome: "in_progress",
      result: "success",
    }, true);
  }

  imageDecoded(decoderPath: "native_browser" | "libheif_worker") {
    if (!this.started || this.settled || this.imageLoaded || !this.context) return;
    this.imageLoaded = true;
    this.emit("image_loaded", {
      validation_stage: "decode_complete",
      decoder_path: decoderPath,
      normalized_error_code: "none",
      conversion_outcome: "in_progress",
    }, true);
  }

  jpegEncodingStarted(decoderPath: "native_browser" | "libheif_worker") {
    if (!this.started || this.settled || this.exportStarted || !this.context) return;
    if (!this.imageLoaded) this.imageDecoded(decoderPath);
    this.exportStarted = true;
    this.emit("export_started", {
      validation_stage: "jpeg_encode",
      decoder_path: decoderPath,
      normalized_error_code: "none",
      conversion_outcome: "in_progress",
    }, true);
  }

  succeed(result: HeicAnalyticsResult) {
    if (!this.started || this.settled || !this.context) return;
    if (!this.imageLoaded) this.imageDecoded(result.decoderPath);
    if (!this.exportStarted) this.jpegEncodingStarted(result.decoderPath);
    this.settled = true;
    this.completed = true;
    const completedProperties = {
      validation_stage: "complete" as const,
      decoder_path: result.decoderPath,
      normalized_error_code: "none" as const,
      conversion_outcome: "success" as const,
      output_bytes: result.outputBytes,
      output_width: result.outputWidth,
      output_height: result.outputHeight,
      result: "success" as const,
    };
    this.emit("export_completed", completedProperties, true);
    this.emit("result_viewed", completedProperties, true);
  }

  fail(
    event: "upload_failed" | "export_failed",
    failureCategory: NonNullable<AnalyticsProperties["failure_category"]>,
    diagnostics: HeicDiagnosticProperties,
  ) {
    if (!this.started || this.settled || !this.context) return;
    this.settled = true;
    this.emit(event, {
      ...diagnostics,
      conversion_outcome: "failure",
      result: "failure",
      failure_category: failureCategory,
    }, true);
  }

  cancel() {
    if (!this.started || this.settled || !this.context) return;
    this.settled = true;
    this.emit(this.exportStarted ? "export_failed" : "upload_failed", {
      validation_stage: "cancelled",
      normalized_error_code: "cancelled",
      conversion_outcome: "cancelled",
      result: "failure",
    }, true);
  }

  download() {
    if (!this.completed || !this.context) return;
    this.downloadClickIndex += 1;
    this.emit("download_clicked", {
      validation_stage: "download",
      conversion_outcome: "success",
      result: "success",
      download_click_index: this.downloadClickIndex,
    }, true);
  }

  private emit(event: AnalyticsEvent, properties: AnalyticsProperties, immediate = false) {
    this.track(event, { ...this.base, ...properties }, immediate);
  }
}
