import { captureAnalyticsEvent, initializeAnalytics, type ToolAnalyticsContext } from "../../lib/analytics";

// Start loading the SDK at page bootstrap so it is ready before the first tool interaction.
void initializeAnalytics();
captureAnalyticsEvent("page_viewed", { page_path: window.location.pathname });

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
