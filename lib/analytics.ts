import posthog from "posthog-js";
import type { ExportFormat } from "./types";
import type { ToolDefinition } from "./tools";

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
  output_format?: ExportFormat;
  result?: "success" | "failure";
  failure_category?: "unsupported_format" | "canvas_error" | "download_error" | "unknown";
  control_key?: string;
  control_value?: number | string;
}

let analyticsInitialized = false;

export function getToolAnalyticsContext(tool?: ToolDefinition): ToolAnalyticsContext | undefined {
  if (!tool) return undefined;

  return {
    tool_id: tool.slug,
    canonical_slug: `/${tool.slug}`,
    family: tool.family,
    operation: tool.operation,
  };
}

export function initializeAnalytics() {
  if (typeof window === "undefined" || analyticsInitialized) return;

  const key = import.meta.env.PUBLIC_POSTHOG_KEY;
  if (!key) return;

  posthog.init(key, {
    api_host: import.meta.env.PUBLIC_POSTHOG_HOST ?? "https://us.i.posthog.com",
    autocapture: false,
    capture_pageview: false,
    disable_session_recording: true,
    persistence: "memory",
  });

  analyticsInitialized = true;
}

export function captureAnalyticsEvent(
  event: AnalyticsEvent,
  properties: AnalyticsProperties = {},
) {
  if (!analyticsInitialized) initializeAnalytics();
  if (!analyticsInitialized) return;

  const safeProperties: AnalyticsProperties = {
    ...properties,
    device_class:
      typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches
        ? "mobile"
        : "desktop",
  };

  posthog.capture(event, safeProperties);
}
