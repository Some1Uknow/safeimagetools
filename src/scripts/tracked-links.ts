import { captureAnalyticsEvent, initializeAnalytics, type ToolAnalyticsContext } from "../../lib/analytics";

let pageViewStarted = false;
function startAnalytics() {
  if (pageViewStarted) return;
  pageViewStarted = true;
  void initializeAnalytics();
  void captureAnalyticsEvent("page_viewed", { page_path: window.location.pathname });
}

// An early interaction starts tracking immediately. Otherwise wait until the page has painted.
window.addEventListener("pointerdown", startAnalytics, { once: true, capture: true });
window.addEventListener("keydown", startAnalytics, { once: true, capture: true });
window.addEventListener("pagehide", startAnalytics, { once: true });
function scheduleAnalytics() {
  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(startAnalytics, { timeout: 2000 });
  } else {
    setTimeout(startAnalytics, 500);
  }
}
if (document.readyState === "complete") scheduleAnalytics();
else window.addEventListener("load", scheduleAnalytics, { once: true });

function bindTrackedLinks() {
  document.querySelectorAll<HTMLAnchorElement>("[data-guide-tool]").forEach((link) => {
    if (link.dataset.analyticsBound === "true") return;
    link.dataset.analyticsBound = "true";
    link.addEventListener("click", () => captureAnalyticsEvent("related_tool_clicked", {
      guide_slug: link.dataset.guideTool,
      page_path: window.location.pathname,
      canonical_slug: link.getAttribute("href")?.replace(/^\//, ""),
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
