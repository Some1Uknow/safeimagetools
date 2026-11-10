export type SponsorProviderEnvironment = "staging" | "production";

export function expectedSponsorDodoMode(environment: unknown): "test_mode" | "live_mode" | null {
  if (environment === "staging") return "test_mode";
  if (environment === "production") return "live_mode";
  return null;
}

export function sponsorCheckoutHost(environment: unknown): string | null {
  if (environment === "staging") return "test.checkout.dodopayments.com";
  if (environment === "production") return "checkout.dodopayments.com";
  return null;
}

export function isDodoProviderLink(
  value: unknown,
  kind: "checkout" | "portal",
  environment: unknown,
): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    const authority = url.href.slice(url.href.indexOf("://") + 3).split(/[/?#]/, 1)[0];
    if (url.protocol !== "https:" || authority.includes("@") || url.port) return false;
    if (kind === "checkout") return Boolean(sponsorCheckoutHost(environment) && url.hostname === sponsorCheckoutHost(environment));
    return /^(?:[a-z0-9-]+\.)*dodopayments\.com$/i.test(url.hostname);
  } catch {
    return false;
  }
}

export function publicSponsorshipReleaseEnabled(value: unknown): boolean {
  return value === "true";
}
