import type { CompressionFormat, ExportFormat } from "./types";
import type { ConversionFormat } from "./conversion";
import type { ToolDefinition } from "./tools";

type PostHogClient = typeof import("posthog-js").default;

export type AnalyticsEvent =
  | "tool_viewed"
  | "upload_started"
  | "image_loaded"
  | "task_state_applied"
  | "control_changed"
  | "export_started"
  | "export_completed"
  | "export_failed"
  | "result_viewed"
  | "download_clicked"
  | "related_tool_clicked"
  | "format_selected";

export interface ToolAnalyticsContext {
  tool_id: string;
  canonical_slug: string;
  family: string;
  operation: string;
}

export interface AnalyticsProperties extends Partial<ToolAnalyticsContext> {
  device_class?: "mobile" | "desktop";
  input_format?: ConversionFormat;
  output_format?: ExportFormat;
  result?: "success" | "failure";
  failure_category?:
    | "unsupported_format"
    | "canvas_error"
    | "download_error"
    | "invalid_target"
    | "impossible_target"
    | "invalid_dimensions"
    | "invalid_image"
    | "unknown";
  control_key?: string;
  control_value?: number | string;
  target_kb?: number;
  compression_format?: CompressionFormat;
  resize_width?: number;
  resize_height?: number;
}

let analyticsClient: PostHogClient | null = null;
let analyticsInitialization: Promise<PostHogClient | null> | null = null;

export function getToolAnalyticsContext(tool?: ToolDefinition): ToolAnalyticsContext | undefined {
  if (!tool) return undefined;

  return {
    tool_id: tool.slug,
    canonical_slug: `/${tool.slug}`,
    family: tool.family,
    operation: tool.operation,
  };
}

export function initializeAnalytics(): Promise<PostHogClient | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (analyticsClient) return Promise.resolve(analyticsClient);
  if (analyticsInitialization) return analyticsInitialization;

  const key = import.meta.env.PUBLIC_POSTHOG_KEY;
  if (!key) return Promise.resolve(null);

  analyticsInitialization = import("posthog-js")
    .then(({ default: posthog }) => {
      posthog.init(key, {
        api_host: import.meta.env.PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com",
        autocapture: false,
        capture_pageview: false,
        disable_session_recording: true,
        persistence: "memory",
      });

      analyticsClient = posthog;
      return posthog;
    })
    .catch(() => null);

  return analyticsInitialization;
}

export function captureAnalyticsEvent(
  event: AnalyticsEvent,
  properties: AnalyticsProperties = {},
) {
  const safeProperties: AnalyticsProperties = {
    ...properties,
    device_class:
      typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches
        ? "mobile"
        : "desktop",
  };

  void initializeAnalytics().then((posthog) => {
    posthog?.capture(event, safeProperties);
  });
}
