import { captureAnalyticsEvent, initializeAnalytics, type ToolAnalyticsContext } from "../../lib/analytics";

let lastPageViewPath: string | null = null;
function trackPageView() {
  const pagePath = window.location.pathname;
  if (lastPageViewPath === pagePath) return;
  const isFirstPageView = lastPageViewPath === null;
  lastPageViewPath = pagePath;
  const deferInitialHomepageLoad = isFirstPageView && pagePath === "/";
  void captureAnalyticsEvent("page_viewed", { page_path: pagePath }, true, { defer: deferInitialHomepageLoad });
}

// Persist the homepage view synchronously, then load the SDK after the first
// render settles. Tool pages initialize immediately; any interaction captured
// before the homepage delay promotes initialization immediately.
void initializeAnalytics({ defer: window.location.pathname === "/" });
trackPageView();
document.addEventListener("astro:page-load", trackPageView);
document.addEventListener("astro:after-swap", trackPageView);
window.addEventListener("popstate", trackPageView);
window.addEventListener("pagehide", () => { void initializeAnalytics(); }, { once: true });
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") void initializeAnalytics();
}, { once: true });

for (const method of ["pushState", "replaceState"] as const) {
  const original = window.history[method];
  window.history[method] = ((...args: Parameters<History[typeof method]>) => {
    const result = original.apply(window.history, args);
    trackPageView();
    return result;
  }) as History[typeof method];
}

function bindTrackedLinks() {
  document.querySelectorAll<HTMLAnchorElement>("[data-guide-tool]").forEach((link) => {
    if (link.dataset.analyticsBound === "true") return;
    link.dataset.analyticsBound = "true";
    link.addEventListener("click", () => captureAnalyticsEvent("related_tool_clicked", {
      guide_slug: link.dataset.guideTool,
      page_path: window.location.pathname,
      canonical_slug: link.pathname,
      link_source: "guide",
    }));
  });
  document.querySelectorAll<HTMLAnchorElement>("[data-related-tool='true']").forEach((link) => {
    if (link.dataset.analyticsBound === "true") return;

    link.dataset.analyticsBound = "true";
    link.addEventListener("click", () => {
      const context: ToolAnalyticsContext = {
        tool_id: link.dataset.toolId ?? "",
        canonical_slug: link.dataset.canonicalSlug ?? "",
        family: link.dataset.family ?? "",
        operation: link.dataset.operation ?? "",
      };
      captureAnalyticsEvent("related_tool_clicked", context);
    });
  });
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bindTrackedLinks, { once: true });
} else {
  bindTrackedLinks();
}
