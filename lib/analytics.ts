import { getLocaleFromPath } from "./i18n/locales";
import type { CompressionFormat, ExportFormat } from "./types";
import type { ConversionFormat } from "./conversion";
import type { ToolDefinition } from "./tools";

import type { Config as MixpanelConfig } from "mixpanel-browser";

type MixpanelClient = typeof import("mixpanel-browser").default;

export type AnalyticsEvent =
  | "page_viewed"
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
  locale?: string;
  page_path?: string;
  guide_slug?: string;
  link_source?: "guide";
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

let analyticsClient: MixpanelClient | null = null;
let analyticsInitialization: Promise<MixpanelClient | null> | null = null;

export function getToolAnalyticsContext(tool?: ToolDefinition): ToolAnalyticsContext | undefined {
  if (!tool) return undefined;

  return {
    tool_id: tool.slug,
    canonical_slug: `/${tool.slug}`,
    family: tool.family,
    operation: tool.operation,
  };
}

export function initializeAnalytics(): Promise<MixpanelClient | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (analyticsClient) return Promise.resolve(analyticsClient);
  if (analyticsInitialization) return analyticsInitialization;

  const token = import.meta.env.PUBLIC_MIXPANEL_TOKEN?.trim();
  if (!token) return Promise.resolve(null);

  analyticsInitialization = import("mixpanel-browser")
    .then(({ default: mixpanel }) => {
      const config = {
        autocapture: false,
        track_pageview: false,
        record_sessions_percent: 0,
        // Keep the SDK's anonymous distinct_id across visits without requiring login.
        disable_persistence: false,
        persistence: "cookie",
        cookie_expiration: 365,
        flags: false,
        remote_settings_mode: "disabled",
        // Let Mixpanel infer approximate city, region, and country from request IP.
        ip: true,
        save_referrer: false,
        stop_utm_persistence: true,
        skip_first_touch_marketing: true,
      } as Partial<MixpanelConfig> & Record<string, unknown>;
      mixpanel.init(token, config);

      analyticsClient = mixpanel;
      return mixpanel;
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
    locale: typeof window !== "undefined" ? getLocaleFromPath(window.location.pathname) : "en",
    device_class:
      typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches
        ? "mobile"
        : "desktop",
  };

  void initializeAnalytics().then((mixpanel) => {
    mixpanel?.track(event, safeProperties);
  });
}
