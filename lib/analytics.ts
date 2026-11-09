import type { CompressionFormat, ExportFormat, Tool } from "./types";
import type { ToolDefinition } from "./tools";
import type { Config as MixpanelConfig } from "mixpanel-browser";
import type { HeicDiagnosticProperties } from "./heic-validation";
import { getLocaleFromPath } from "./i18n/locales";

type MixpanelClient = typeof import("mixpanel-browser").default;

export type AnalyticsEvent =
  | "paywall_opened"
  | "paywall_closed"
  | "premium_plan_selected"
  | "subscribe_clicked"
  | "checkout_auth_opened"
  | "checkout_auth_completed"
  | "checkout_started"
  | "checkout_opened"
  | "checkout_failed"
  | "checkout_cancelled"
  | "checkout_popup_blocked"
  | "checkout_unavailable"
  | "page_viewed"
  | "tool_viewed"
  | "file_uploaded"
  | "editor_opened"
  | "editor_tool_selected"
  | "editor_action_applied"
  | "upload_started"
  | "upload_failed"
  | "image_loaded"
  | "task_state_applied"
  | "control_changed"
  | "validation_failed"
  | "export_started"
  | "export_completed"
  | "export_failed"
  | "result_viewed"
  | "download_clicked"
  | "download_failed"
  | "batch_started"
  | "batch_completed"
  | "batch_failed"
  | "preview_ready"
  | "subscription_confirmed"
  | "related_tool_clicked"
  | "format_selected";

export type EditorActionType =
  | "adjustment_changed"
  | "compression_target_changed"
  | "crop_applied"
  | "crop_aspect_ratio_selected"
  | "drawing_added"
  | "drawings_cleared"
  | "edit_after_export"
  | "export_quality_changed"
  | "export_scale_changed"
  | "export_format_selected"
  | "filter_applied"
  | "flip_horizontal"
  | "flip_vertical"
  | "redo"
  | "resize_dimensions_changed"
  | "resize_mode_changed"
  | "rotate_left"
  | "rotate_right"
  | "shape_added"
  | "shape_removed"
  | "start_over"
  | "text_added"
  | "text_removed"
  | "undo";

type AttributionMethod = "utm" | "referrer" | "direct_or_unknown";
type AnalyticsEnvironment = "development" | "preview" | "production" | "other";
export type AnalyticsProcessingMode = "client" | "server" | "batch";
export type AnalyticsErrorCategory =
  | "unsupported_format"
  | "canvas_error"
  | "download_error"
  | "invalid_target"
  | "impossible_target"
  | "invalid_dimensions"
  | "invalid_image"
  | "file_read_error"
  | "image_decode_error"
  | "encoding_failure"
  | "unknown";

export interface ToolAnalyticsContext {
  tool_id: string;
  canonical_slug: string;
  family: string;
  operation: string;
  tool_category?: string;
}

export interface AnalyticsProperties extends Partial<ToolAnalyticsContext>, Partial<HeicDiagnosticProperties> {
  locale?: string;
  product_id?: "safeimagetools";
  site_id?: string;
  hostname?: string;
  page_path?: string;
  guide_slug?: string;
  link_source?: "guide";
  landing_path?: string;
  acquisition_source?: string;
  attribution_method?: AttributionMethod;
  referrer_domain?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  environment?: AnalyticsEnvironment;
  is_internal?: boolean;
  analytics_schema_version?: number;
  release_version?: string;
  session_id?: string;
  device_class?: "mobile" | "desktop";
  file_count?: number;
  processing_mode?: AnalyticsProcessingMode;
  success?: boolean;
  error_category?: AnalyticsErrorCategory;
  editor_mode?: "standalone" | "tool_page";
  editor_tool?: Tool;
  previous_editor_tool?: Tool;
  action_type?: EditorActionType;
  task_attempt_id?: string;
  export_id?: string;
  attempt_number?: number;
  upload_method?: "file_picker" | "drag_drop";
  input_size_bucket?: string;
  input_pixel_bucket?: string;
  output_size_bucket?: string;
  output_pixel_bucket?: string;
  upload_duration_ms?: number;
  duration_ms?: number;
  reduction_percent?: number;
  target_met?: boolean;
  actions_used?: EditorActionType[];
  edit_action_count?: number;
  download_click_index?: number;
  ms_since_result?: number;
  stage?: "file_selection" | "file_read" | "image_decode" | "settings" | "export";
  format_scope?: "export" | "compression" | "resize";
  reason_code?: string;
  field?: string;
  shape_type?: string;
  rotation_degrees?: number;
  output_bytes?: number;
  output_width?: number;
  output_height?: number;
  input_format?: string;
  output_format?: ExportFormat | "zip" | "avif" | "gif" | "pdf" | "ico" | "text";
  image_tier?: "preview" | "hd";
  plan?: "monthly" | "yearly" | "starter" | "max";
  paywall_source?: "pricing" | "portrait_hd" | "batch_heic" | "batch_limit";
  paywall_surface?: "page" | "dialog" | "popup";
  auth_state?: "signed_out" | "signed_in";
  flow_id?: string;
  batch_task?: "resize" | "compress" | "convert" | "crop" | "watermark";
  batch_file_count?: number;
  batch_paid_item_count?: number;
  batch_completed_count?: number;
  batch_failed_count?: number;
  batch_cancelled_count?: number;
  batch_output_bytes?: number;
  batch_stopped?: boolean;
  result?: "success" | "failure";
  failure_category?: AnalyticsErrorCategory;
  control_key?: string;
  control_value?: number | string;
  target_kb?: number;
  compression_format?: CompressionFormat;
  export_scale?: number;
  export_quality?: number;
  resize_width?: number;
  resize_height?: number;
  resize_mode?: "crop" | "fit" | "stretch";
}

let analyticsClient: MixpanelClient | null = null;
let analyticsInitialization: Promise<MixpanelClient | null> | null = null;
let analyticsLoadPromise: Promise<MixpanelClient | null> | null = null;
let scheduledAnalyticsStart: (() => void) | null = null;
let scheduledAnalyticsCancel: (() => void) | null = null;
let analyticsAccountId: string | null = null;
let analyticsIdentityGeneration = 0;
// Version 7 adds a domain-independent product identity while retaining site_id
// for compatibility with historical iloveimg.fun and safeimagetools.com reports.
const ANALYTICS_SCHEMA_VERSION = 7;
const ANALYTICS_SESSION_KEY = "iloveimg.analytics.session.v1";
const ANALYTICS_INTERNAL_KEY = "iloveimg.analytics.internal.v1";
const PENDING_NAVIGATION_EVENTS_KEY = "iloveimg.analytics.pending-navigation.v1";
const MAX_PENDING_NAVIGATION_EVENTS = 20;
let volatileInternal = false;
let volatileSessionContext: SessionAnalyticsContext | null = null;

interface PendingNavigationEvent {
  id: string;
  event: "page_viewed" | "related_tool_clicked";
  properties: AnalyticsProperties;
}

function readPendingNavigationEvents(): PendingNavigationEvent[] {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(PENDING_NAVIGATION_EVENTS_KEY) ?? "[]") as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((event): event is PendingNavigationEvent =>
      typeof event === "object" && event !== null &&
      typeof (event as PendingNavigationEvent).id === "string" &&
      ((event as PendingNavigationEvent).event === "page_viewed" ||
        (event as PendingNavigationEvent).event === "related_tool_clicked") &&
      typeof (event as PendingNavigationEvent).properties === "object" &&
      (event as PendingNavigationEvent).properties !== null,
    );
  } catch {
    return [];
  }
}

function writePendingNavigationEvents(events: PendingNavigationEvent[]): boolean {
  try {
    if (events.length) {
      sessionStorage.setItem(PENDING_NAVIGATION_EVENTS_KEY, JSON.stringify(events));
    } else {
      sessionStorage.removeItem(PENDING_NAVIGATION_EVENTS_KEY);
    }
    return true;
  } catch {
    return false;
  }
}

function persistPendingNavigationEvent(
  event: PendingNavigationEvent["event"],
  properties: AnalyticsProperties,
): string | null {
  const id = createAnalyticsId();
  const events = readPendingNavigationEvents();
  events.push({ id, event, properties });
  return writePendingNavigationEvents(events.slice(-MAX_PENDING_NAVIGATION_EVENTS)) ? id : null;
}

function removePendingNavigationEvent(id: string): boolean {
  const events = readPendingNavigationEvents();
  const remaining = events.filter((event) => event.id !== id);
  if (remaining.length === events.length) return false;
  return writePendingNavigationEvents(remaining);
}

function flushPendingNavigationEvents(mixpanel: MixpanelClient): void {
  const events = readPendingNavigationEvents();
  if (!events.length || !writePendingNavigationEvents([])) return;
  for (const event of events) {
    mixpanel.track(event.event, event.properties, {
      send_immediately: true,
      transport: "sendBeacon",
    });
  }
}
const FAST_LIFECYCLE_EVENTS: ReadonlySet<AnalyticsEvent> = new Set([
  "page_viewed",
  "tool_viewed",
  "file_uploaded",
  "upload_started",
  "upload_failed",
  "image_loaded",
  "export_started",
  "export_completed",
  "export_failed",
  "result_viewed",
  "download_clicked",
  "download_failed",
  "related_tool_clicked",
  "batch_started",
  "batch_completed",
  "batch_failed",
  "checkout_started",
  "checkout_opened",
  "checkout_failed",
  "checkout_cancelled",
  "checkout_unavailable",
  "subscription_confirmed",
]);

const SUCCESS_EVENTS: ReadonlySet<AnalyticsEvent> = new Set([
  "file_uploaded",
  "image_loaded",
  "export_completed",
  "result_viewed",
  "download_clicked",
  "batch_completed",
  "subscription_confirmed",
]);

const FAILURE_EVENTS: ReadonlySet<AnalyticsEvent> = new Set([
  "upload_failed",
  "export_failed",
  "download_failed",
  "batch_failed",
]);

const SENSITIVE_PROPERTY = /(?:^|_)(?:email|filename|file_name|image_data|image_bytes|image_content|file_contents|pixels|blob)(?:$|_)/i;

const LIFECYCLE_EVENTS: ReadonlySet<AnalyticsEvent> = new Set([
  "file_uploaded",
  "upload_started",
  "upload_failed",
  "image_loaded",
  "export_started",
  "export_completed",
  "export_failed",
  "result_viewed",
  "download_clicked",
  "download_failed",
]);

const BATCH_EVENTS: ReadonlySet<AnalyticsEvent> = new Set([
  "batch_started",
  "batch_completed",
  "batch_failed",
]);

interface SessionAnalyticsContext {
  session_id: string;
  landing_path: string;
  acquisition_source: string;
  attribution_method: AttributionMethod;
  referrer_domain?: string;
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
}

export function createAnalyticsId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 14)}`;
}

function sanitizeUtmValue(value: string | null): string | undefined {
  if (!value) return undefined;
  const normalized = value.trim().replace(/\s+/g, "-");
  return /^[a-zA-Z0-9._-]{1,80}$/.test(normalized) ? normalized : undefined;
}

function getAnalyticsEnvironment(hostname: string): AnalyticsEnvironment {
  if (hostname === "localhost" || hostname === "127.0.0.1" || hostname.endsWith(".localhost")) {
    return "development";
  }
  if (hostname.endsWith(".vercel.app")) return "preview";
  if (
    hostname === "safeimagetools.com" ||
    hostname === "www.safeimagetools.com" ||
    hostname === "iloveimg.fun" ||
    hostname === "www.iloveimg.fun"
  ) return "production";
  return "other";
}

function getExternalReferrerDomain(hostname: string): string | undefined {
  if (typeof document === "undefined" || !document.referrer) return undefined;

  try {
    const referrerHostname = new URL(document.referrer).hostname.toLowerCase();
    if (
      referrerHostname === hostname ||
      referrerHostname === "safeimagetools.com" ||
      referrerHostname === "www.safeimagetools.com" ||
      referrerHostname === "iloveimg.fun" ||
      referrerHostname === "www.iloveimg.fun" ||
      referrerHostname.endsWith(".iloveimg.fun")
    ) {
      return undefined;
    }
    return referrerHostname;
  } catch {
    return undefined;
  }
}

function getSessionAnalyticsContext(): SessionAnalyticsContext {
  const url = new URL(window.location.href);

  if (volatileSessionContext) return volatileSessionContext;

  try {
    const stored = sessionStorage.getItem(ANALYTICS_SESSION_KEY);
    if (stored) {
      const parsed = JSON.parse(stored) as Partial<SessionAnalyticsContext>;
      if (
        typeof parsed.session_id === "string" &&
        typeof parsed.landing_path === "string" &&
        typeof parsed.acquisition_source === "string" &&
        (parsed.attribution_method === "utm" ||
          parsed.attribution_method === "referrer" ||
          parsed.attribution_method === "direct_or_unknown")
      ) {
        return {
          session_id: parsed.session_id,
          landing_path: parsed.landing_path,
          acquisition_source: parsed.acquisition_source,
          attribution_method: parsed.attribution_method,
          referrer_domain: parsed.referrer_domain,
          utm_source: parsed.utm_source,
          utm_medium: parsed.utm_medium,
          utm_campaign: parsed.utm_campaign,
          utm_content: parsed.utm_content,
        };
      }
    }
  } catch {
    // Tracking continues with an in-memory session if browser storage is unavailable.
  }

  const hostname = window.location.hostname.toLowerCase();
  const referrerDomain = getExternalReferrerDomain(hostname);
  const utmSource = sanitizeUtmValue(url.searchParams.get("utm_source"));
  const utmMedium = sanitizeUtmValue(url.searchParams.get("utm_medium"));
  const utmCampaign = sanitizeUtmValue(url.searchParams.get("utm_campaign"));
  const utmContent = sanitizeUtmValue(url.searchParams.get("utm_content"));
  const hasUtm = Boolean(utmSource || utmMedium || utmCampaign);
  const attributionMethod: AttributionMethod = hasUtm
    ? "utm"
    : referrerDomain
      ? "referrer"
      : "direct_or_unknown";
  const sessionContext: SessionAnalyticsContext = {
    session_id: createAnalyticsId(),
    landing_path: url.pathname,
    acquisition_source: utmSource ?? referrerDomain ?? "direct_or_unknown",
    attribution_method: attributionMethod,
    ...(referrerDomain ? { referrer_domain: referrerDomain } : {}),
    ...(utmSource ? { utm_source: utmSource } : {}),
    ...(utmMedium ? { utm_medium: utmMedium } : {}),
    ...(utmCampaign ? { utm_campaign: utmCampaign } : {}),
    ...(utmContent ? { utm_content: utmContent } : {}),
  };

  try {
    sessionStorage.setItem(ANALYTICS_SESSION_KEY, JSON.stringify(sessionContext));
  } catch {
    volatileSessionContext = sessionContext;
  }

  return sessionContext;
}

function getCommonAnalyticsProperties(): Partial<AnalyticsProperties> {
  if (typeof window === "undefined") return {};

  const hostname = window.location.hostname.toLowerCase();
  const environment = getAnalyticsEnvironment(hostname);
  const isMarkedInternal = new URL(window.location.href).searchParams.get("analytics_internal") === "1";
  const configuredReleaseVersion = import.meta.env.PUBLIC_RELEASE_VERSION?.trim();
  const releaseVersion = configuredReleaseVersion && /^[a-zA-Z0-9._-]{1,64}$/.test(configuredReleaseVersion)
    ? configuredReleaseVersion
    : "0.1.0";
  // Keep QA activity marked after navigating to another tool in the same tab.
  volatileInternal ||= isMarkedInternal;
  try {
    if (isMarkedInternal) sessionStorage.setItem(ANALYTICS_INTERNAL_KEY, "1");
    volatileInternal ||= sessionStorage.getItem(ANALYTICS_INTERNAL_KEY) === "1";
  } catch {
    // The in-memory marker still covers this page when storage is blocked.
  }

  return {
    // Stable across future domain or brand changes; never derived from user input.
    product_id: "safeimagetools",
    // The site_id denotes the production product domain; hostname remains the actual request host.
    site_id: "safeimagetools.com",
    hostname,
    page_path: window.location.pathname,
    locale: getLocaleFromPath(window.location.pathname),
    ...getSessionAnalyticsContext(),
    environment,
    is_internal: environment !== "production" || volatileInternal,
    analytics_schema_version: ANALYTICS_SCHEMA_VERSION,
    release_version: releaseVersion,
    auth_state: analyticsAccountId ? "signed_in" : "signed_out",
  };
}

export function getToolAnalyticsContext(tool?: ToolDefinition): ToolAnalyticsContext | undefined {
  if (!tool) return undefined;

  return {
    tool_id: tool.slug,
    canonical_slug: `/${tool.slug}`,
    family: tool.family,
    operation: tool.operation,
    tool_category: tool.family,
  };
}

export function getEditorAnalyticsContext(tool?: ToolDefinition): ToolAnalyticsContext {
  return (
    getToolAnalyticsContext(tool) ?? {
      tool_id: "image-editor",
      canonical_slug: "/editor",
      family: "editor",
      operation: "image-editing",
      tool_category: "editor",
    }
  );
}

interface AnalyticsInitializationOptions {
  defer?: boolean;
}

function loadAnalyticsNow(token: string): Promise<MixpanelClient | null> {
  if (analyticsClient) return Promise.resolve(analyticsClient);
  if (analyticsLoadPromise) return analyticsLoadPromise;

  analyticsLoadPromise = import("mixpanel-browser")
    .then(({ default: mixpanel }) => {
      const config = {
        autocapture: false,
        track_pageview: false,
        track_marketing: false,
        record_sessions_percent: 0,
        // Keep explicit, sanitized attribution fields; block full URLs and precise display size.
        property_blacklist: [
          "$current_url",
          "$referrer",
          "$referring_domain",
          "$initial_referrer",
          "$initial_referring_domain",
          "$screen_height",
          "$screen_width",
          "$device",
          "current_url_search",
        ],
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
      flushPendingNavigationEvents(mixpanel);
      return mixpanel;
    })
    .catch((error) => {
      analyticsLoadPromise = null;
      throw error;
    });

  return analyticsLoadPromise;
}

export function initializeAnalytics(options: AnalyticsInitializationOptions = {}): Promise<MixpanelClient | null> {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (analyticsClient) return Promise.resolve(analyticsClient);
  if (analyticsInitialization) {
    // A user action should never wait for the idle timeout. The queued page view
    // remains safe because it is flushed by the same singleton initialization.
    if (!options.defer && scheduledAnalyticsStart) scheduledAnalyticsStart();
    return analyticsInitialization;
  }

  const token = import.meta.env.PUBLIC_MIXPANEL_TOKEN?.trim();
  if (!token) return Promise.resolve(null);

  if (!options.defer) {
    analyticsInitialization = loadAnalyticsNow(token).catch(() => {
      // A transient SDK load failure must not disable tracking for the rest of the visit.
      analyticsInitialization = null;
      return null;
    });
    return analyticsInitialization;
  }

  analyticsInitialization = new Promise<MixpanelClient | null>((resolve, reject) => {
    let started = false;
    const start = () => {
      if (started) return;
      started = true;
      scheduledAnalyticsStart = null;
      const cancel = scheduledAnalyticsCancel;
      scheduledAnalyticsCancel = null;
      cancel?.();
      loadAnalyticsNow(token).then(resolve, reject);
    };
    scheduledAnalyticsStart = start;

    // Keep the SDK off the initial render path on landing pages. A user action
    // or page exit promotes the queued page view immediately.
    const timeoutId = window.setTimeout(start, 3000);
    scheduledAnalyticsCancel = () => window.clearTimeout(timeoutId);
  }).catch(() => {
    // A transient SDK load failure must not disable tracking for the rest of the visit.
    analyticsInitialization = null;
    return null;
  });

  return analyticsInitialization;
}

function normalizeAnalyticsAccountId(accountId: string | null | undefined): string | null {
  const normalized = accountId?.trim() ?? "";
  // Account IDs are opaque internal identifiers. Reject malformed values rather than
  // ever forwarding an email address, display name, or arbitrary user input.
  return /^[A-Za-z0-9_-]{1,128}$/.test(normalized) ? normalized : null;
}

/** Associate future events with an opaque internal account ID, never an email. */
export function identifyAnalyticsUser(accountId: string | null | undefined): Promise<void> {
  const normalized = normalizeAnalyticsAccountId(accountId);
  const generation = ++analyticsIdentityGeneration;
  if (!normalized) return Promise.resolve();
  if (analyticsAccountId === normalized) return Promise.resolve();

  return initializeAnalytics().then((mixpanel) => {
    if (!mixpanel || generation !== analyticsIdentityGeneration) return;
    mixpanel.identify(normalized);
    analyticsAccountId = normalized;
  });
}

/** End the authenticated identity and let Mixpanel create a fresh anonymous identity. */
export function resetAnalyticsIdentity(): Promise<void> {
  const generation = ++analyticsIdentityGeneration;
  analyticsAccountId = null;
  return initializeAnalytics().then((mixpanel) => {
    if (!mixpanel || generation !== analyticsIdentityGeneration) return;
    mixpanel.reset();
  });
}

function sanitizeAnalyticsProperties(
  event: AnalyticsEvent,
  properties: AnalyticsProperties,
): AnalyticsProperties {
  const filtered = Object.fromEntries(
    Object.entries(properties).filter(([key]) => !SENSITIVE_PROPERTY.test(key)),
  ) as AnalyticsProperties;
  const withLifecycleDefaults = (LIFECYCLE_EVENTS.has(event) || BATCH_EVENTS.has(event))
    ? {
        ...filtered,
        file_count: filtered.file_count ?? (typeof filtered.batch_file_count === "number" ? filtered.batch_file_count : 1),
        processing_mode: filtered.processing_mode ?? (filtered.batch_task ? "batch" : "client"),
      }
    : filtered;
  const withOutcome = SUCCESS_EVENTS.has(event) && withLifecycleDefaults.success === undefined
    ? { ...withLifecycleDefaults, success: true }
    : FAILURE_EVENTS.has(event) && withLifecycleDefaults.success === undefined
      ? { ...withLifecycleDefaults, success: false }
      : withLifecycleDefaults;
  if (FAILURE_EVENTS.has(event) && withOutcome.error_category === undefined && withOutcome.failure_category) {
    return { ...withOutcome, error_category: withOutcome.failure_category };
  }
  return withOutcome;
}

export function captureAnalyticsEvent(
  event: AnalyticsEvent,
  properties: AnalyticsProperties = {},
  immediate = false,
  options: AnalyticsInitializationOptions = {},
) {
  if (!import.meta.env.PUBLIC_MIXPANEL_TOKEN?.trim()) return;

  const safeProperties: AnalyticsProperties = sanitizeAnalyticsProperties(event, {
    ...getCommonAnalyticsProperties(),
    ...properties,
    device_class:
      typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches
        ? "mobile"
        : "desktop",
  });

  const sendImmediately = immediate || FAST_LIFECYCLE_EVENTS.has(event);
  const pendingNavigationId = event === "related_tool_clicked" || event === "page_viewed"
    ? persistPendingNavigationEvent(event, safeProperties)
    : null;

  return initializeAnalytics(options).then((mixpanel) => {
    if (!mixpanel) return;
    if (pendingNavigationId && !removePendingNavigationEvent(pendingNavigationId)) return;
    mixpanel.track(event, safeProperties, sendImmediately
      ? { send_immediately: true, transport: "sendBeacon" }
      : {});
  });
}
