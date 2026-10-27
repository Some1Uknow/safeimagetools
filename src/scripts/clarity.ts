type ClarityCommand = [command: string, ...arguments_: unknown[]];
type ClarityQueueEntry = IArguments & { 0: string };

interface ClarityQueueFunction {
  (...arguments_: ClarityCommand): void;
  q?: ClarityQueueEntry[];
}

declare global {
  interface Window {
    clarity?: ClarityQueueFunction;
  }
}

const projectId = import.meta.env.PUBLIC_CLARITY_PROJECT_ID?.trim();
const hostname = window.location.hostname.toLowerCase();
const isProductionHost = hostname === "safeimagetools.com" || hostname === "www.safeimagetools.com";
const isStaging = import.meta.env.PUBLIC_DEPLOYMENT_ENVIRONMENT === "staging";
const privateRoute = /^\/(?:account|billing|subscribe|sign-in|sign-up|forgot-password|reset-password)(?:\/|$)/.test(
  window.location.pathname,
);
const safeQueryKeys = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
  "checkout",
]);
const hasUnrecognizedQuery = [...new URLSearchParams(window.location.search).entries()].some(
  ([key, value]) => {
    if (!safeQueryKeys.has(key)) return true;
    if (key === "checkout") return value !== "cancelled";
    return !/^[a-zA-Z0-9._-]{1,80}$/.test(value.trim());
  },
);

if (
  projectId &&
  /^[a-zA-Z0-9_-]{6,64}$/.test(projectId) &&
  isProductionHost &&
  !isStaging &&
  !privateRoute &&
  !hasUnrecognizedQuery &&
  !window.clarity
) {
  // Clarity's bootstrap expects the same Arguments queue used in Microsoft's snippet.
  const clarity: ClarityQueueFunction = function () {
    clarity.q ??= [];
    // eslint-disable-next-line prefer-rest-params
    clarity.q.push(arguments as ClarityQueueEntry);
  };

  // Do not grant consent here; Clarity's regional Consent Mode stays denied by default.
  window.clarity = clarity;

  let loaded = false;
  const loadClarity = () => {
    if (loaded) return;
    loaded = true;
    const script = document.createElement("script");
    script.async = true;
    script.src = `https://www.clarity.ms/tag/${projectId}`;
    document.head.appendChild(script);
  };
  const scheduleClarity = () => {
    if ("requestIdleCallback" in window) window.requestIdleCallback(loadClarity, { timeout: 3000 });
    else setTimeout(loadClarity, 1000);
  };
  window.addEventListener("pointerdown", loadClarity, { once: true, capture: true });
  window.addEventListener("keydown", loadClarity, { once: true, capture: true });
  if (document.readyState === "complete") scheduleClarity();
  else window.addEventListener("load", scheduleClarity, { once: true });
}
