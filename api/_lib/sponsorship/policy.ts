import { defaultLocale, getPublishedLocales } from '../../../lib/i18n/locales.ts';
import { isDodoProviderLink } from '../../../lib/sponsorship-policy.ts';

export const SPONSOR_HOST = 'safeimagetools.com';
export const SPONSOR_SITE_TAG = '09d46d7f43e845a2bf8575829b1551cb';
export const SLOT_COUNT = 10; // DB still allows positions 1–10 so existing paid obligations are preserved.
export const PUBLIC_SLOT_COUNT = 6; // Founding-sponsor positions shown on the homepage and available for new purchases.
export const BANNER_SIZE = 300;
export const MAX_BANNER_BYTES = 512 * 1024;
export function eligiblePath(path: string): boolean {
  // Editorial pages only; never tool, account, payment or locale routes.
  return /^\/guides\/[a-z0-9-]+$/.test(path);
}
export function homepagePath(path: string): boolean {
  // The default homepage plus the exact homepages of published locales only;
  // draft or unknown locale prefixes stay rejected.
  return path === '/' || getPublishedLocales().some((locale) => locale.code !== defaultLocale && path === `/${locale.code}`);
}
export function isAutomated(headers: Record<string, string | string[] | undefined>): boolean {
  const ua = headers['user-agent'];
  return typeof ua !== 'string' || !ua || /bot|crawl|spider|headless|preview|lighthouse/i.test(ua) ||
    Boolean(headers['purpose'] || headers['sec-purpose'] || headers['x-moz']);
}
export function destinationUrl(input: unknown): string {
  if (typeof input !== 'string' || input.length > 2048 || /[\x00-\x20\\]/.test(input)) throw new Error('invalid_destination');
  const u = new URL(input);
  if (u.protocol !== 'https:' || u.username || u.password || u.port || u.hash ||
    !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i.test(u.hostname) ||
    /(?:^|\.)(?:localhost|local|internal|invalid|test|example|onion)$/.test(u.hostname) ||
    /(?:^|\.)(?:nip\.io|sslip\.io|localtest\.me)$/.test(u.hostname)) throw new Error('invalid_destination');
  return u.href;
}
export function isAdmin(userId: string, env = process.env): boolean {
  return (env.SPONSOR_ADMIN_USER_IDS ?? '').split(',').map(v => v.trim()).filter(Boolean).includes(userId);
}
export function providerLink(value: unknown, kind: 'checkout' | 'portal', env=process.env): value is string {
  return isDodoProviderLink(value, kind, env.PREMIUM_DEPLOYMENT_ENVIRONMENT);
}
