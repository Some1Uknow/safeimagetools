const imageMutations = new Set(["/api/images/create", "/api/images/submit", "/api/images/render", "/api/images/cancel", "/api/images/claim"]);
const imageAdmission = new Set(["/api/images/create", "/api/images/submit", "/api/images/render"]);
const sponsorDelivery = new Set(["/api/sponsorship/serve", "/api/sponsorship/home-slots", "/api/sponsorship/impression", "/api/sponsorship/click"]);

export function needsImageHeartbeat({ path, method }) {
  return method === "POST" && imageAdmission.has(path);
}

export function requestWake({ path, method, status }) {
  // A handler can commit a durable row before a later dependency/response fails.
  // Rescan known writes on 5xx too; gateway/auth/validation failures stay quiet.
  if (method !== "POST" || !((status >= 200 && status < 300) || status >= 500)) return null;
  if (imageMutations.has(path)) return { reason: "image_write", image: path === "/api/images/submit" || path === "/api/images/render" };
  if (path === "/api/dodo-webhook") return { reason: "webhook", billing: true, sponsorship: true };
  if (["/api/billing/checkout", "/api/billing/checkout-status"].includes(path)) return { reason: "billing_write" };
  if (path.startsWith("/api/sponsorship/")) return { reason: "sponsorship_write", sponsorship: !sponsorDelivery.has(path) };
  return null;
}
