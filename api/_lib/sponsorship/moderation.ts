import { resolve4 } from 'node:dns/promises';
import { request } from 'node:https';
import sharp from 'sharp';
import { consumeRateLimits } from '../rate-limits.ts';
import { BANNER_SIZE, MAX_BANNER_BYTES, destinationUrl } from './policy.ts';

// Shared PostgreSQL counters bound provider usage across processes and retries.
const screeningLimits = { webrisk: 100, 'scanner-submit': 20, 'scanner-result': 100 } as const;
export type ScreeningKind = keyof typeof screeningLimits;

export async function screeningRequest<T>(
  kind: ScreeningKind,
  work: () => Promise<T>,
  limiter = consumeRateLimits,
): Promise<T> {
  const budget = await limiter([
    { scope: `sponsor-screening-${kind}`, identity: 'all', limit: screeningLimits[kind], windowSeconds: 86400 },
  ]);
  if (!budget.allowed) throw new Error('screening_daily_limit');
  return work();
}

// A scan still reported as processing after this long is abandoned so a later
// attempt can submit a fresh scan instead of polling forever.
const SCAN_POLL_TIMEOUT_MS = 15 * 60 * 1000;
// A finished report with no verdicts is not pending forever. Keep its ID and
// use at most two additional result-only checks before allowing a fresh scan.
const MAX_SCAN_INCONCLUSIVE_RECHECKS = 2;

export function publicIPv4(address: string): boolean {
  const p = address.split('.').map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  const [a, b, c] = p;
  return !(
    a === 0 ||
    a === 10 ||
    a === 127 ||
    a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 168 || b === 0 || b === 2)) ||
    (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) ||
    (a === 203 && b === 0 && c === 113)
  );
}

async function head(url: string): Promise<{ status: number; location?: string }> {
  const u = new URL(destinationUrl(url));
  const addresses = await resolve4(u.hostname);
  if (!addresses.length || addresses.some((ip) => !publicIPv4(ip))) throw new Error('unsafe_dns');
  // Pin the checked address for this TLS request; a second DNS resolution cannot rebind it.
  return new Promise((resolve, reject) => {
    const r = request(
      u,
      {
        method: 'HEAD',
        family: 4,
        lookup: (_host, _opts, cb) => cb(null, addresses[0], 4),
        timeout: 5000,
        headers: { 'User-Agent': 'SafeImageTools-SponsorReview/1.0' },
      },
      (res) => {
        resolve({ status: res.statusCode ?? 0, location: res.headers.location });
        res.destroy();
      },
    );
    r.on('timeout', () => r.destroy(new Error('destination_timeout')));
    r.on('error', () => reject(new Error('destination_unavailable')));
    r.end();
  });
}

export async function redirectChain(input: string, probe = head): Promise<string[]> {
  const chain: string[] = [];
  let url = destinationUrl(input);
  for (let i = 0; i < 6; i++) {
    if (chain.includes(url)) throw new Error('redirect_loop');
    chain.push(url);
    const response = await probe(url);
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      if (!response.location) throw new Error('unsafe_redirect');
      url = destinationUrl(new URL(response.location, url).href);
      continue;
    }
    if (response.status < 200 || response.status >= 300) throw new Error('destination_unavailable');
    return chain;
  }
  throw new Error('redirect_limit');
}

export async function optimizeBanner(bytes: Buffer, mime: unknown): Promise<Buffer> {
  if (bytes.length < 1 || bytes.length > MAX_BANNER_BYTES || !['image/png', 'image/jpeg'].includes(String(mime))) {
    throw new Error('invalid_banner');
  }
  const image = sharp(bytes, { limitInputPixels: BANNER_SIZE * BANNER_SIZE, failOn: 'warning', animated: true });
  let format: string | undefined, width: number | undefined, height: number | undefined, pages: number | undefined;
  try {
    ({ format, width, height, pages } = await image.metadata());
  } catch {
    throw new Error('invalid_banner');
  }
  if (
    (mime === 'image/png' && format !== 'png') ||
    (mime === 'image/jpeg' && format !== 'jpeg') ||
    width !== BANNER_SIZE ||
    height !== BANNER_SIZE ||
    (pages ?? 1) !== 1
  ) {
    throw new Error('invalid_banner');
  }
  // Decode and re-encode; removes EXIF, trailing data and embedded metadata. Never serve originals.
  try {
    return await image.rotate().png({ compressionLevel: 9 }).toBuffer();
  } catch {
    throw new Error('invalid_banner');
  }
}


async function jsonResponse(r: Response, code = 'screening_unavailable') {
  if (!r.ok) throw new Error(code);
  return r.json();
}

export async function webRisk(
  url: string,
  env = process.env,
  fetcher = fetch,
  limiter = consumeRateLimits,
): Promise<boolean> {
  if (!env.SPONSOR_WEB_RISK_KEY) throw new Error('webrisk_not_configured');
  const u = new URL('https://webrisk.googleapis.com/v1/uris:search');
  u.searchParams.set('uri', url);
  for (const threat of ['MALWARE', 'SOCIAL_ENGINEERING', 'UNWANTED_SOFTWARE']) {
    u.searchParams.append('threatTypes', threat);
  }
  let response: Response;
  try {
    response = await screeningRequest(
      'webrisk',
      () =>
        fetcher(u, {
          headers: { 'X-Goog-Api-Key': env.SPONSOR_WEB_RISK_KEY! },
          signal: AbortSignal.timeout(8000),
        }),
      limiter,
    );
  } catch (error) {
    if (error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError')) {
      throw new Error('webrisk_timeout');
    }
    throw error;
  }
  const body = await jsonResponse(response, 'webrisk_unavailable');
  return !body.threat;
}

export interface ScanResult {
  scanId: string;
  ready: boolean;
  blocked: boolean;
  categories: string[];
  effectiveUrl: string | null;
  submitted?: boolean;
  pending?: boolean;
  inconclusive?: boolean;
}

function objectOf(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function categoriesOf(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  const categories: string[] = [];
  for (const item of value) {
    const name = typeof item === 'string' ? item : objectOf(item).name;
    if (typeof name !== 'string' || !name.trim()) return null;
    categories.push(name.trim());
  }
  return categories;
}

function pendingScan(scanId: string): ScanResult {
  return { scanId, ready: false, blocked: false, categories: [], effectiveUrl: null, pending: true };
}

export async function scanner(
  url: string,
  scanId?: string,
  env = process.env,
  fetcher = fetch,
  limiter = consumeRateLimits,
): Promise<ScanResult> {
  if (!env.SPONSOR_CF_SCANNER_TOKEN || !env.SPONSOR_CF_ACCOUNT_ID) throw new Error('scanner_not_configured');
  const root = `https://api.cloudflare.com/client/v4/accounts/${env.SPONSOR_CF_ACCOUNT_ID}/urlscanner/v2`;
  const kind: ScreeningKind = scanId ? 'scanner-result' : 'scanner-submit';
  let response: Response;
  try {
    response = await screeningRequest(
      kind,
      () =>
        fetcher(scanId ? `${root}/result/${encodeURIComponent(scanId)}` : `${root}/scan`, {
          method: scanId ? 'GET' : 'POST',
          headers: {
            Authorization: `Bearer ${env.SPONSOR_CF_SCANNER_TOKEN}`,
            'Content-Type': 'application/json',
          },
          ...(scanId ? {} : { body: JSON.stringify({ url, visibility: 'Unlisted' }) }),
          signal: AbortSignal.timeout(15000),
        }),
      limiter,
    );
  } catch (error) {
    if (error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError')) {
      throw new Error('scanner_timeout');
    }
    throw error;
  }
  // The v2 result endpoint returns 404 until the scan has produced a report.
  if (scanId && response.status === 404) return pendingScan(scanId);
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new Error('scanner_auth');
    if (response.status === 429) throw new Error('scanner_rate_limited');
    throw new Error('scanner_unavailable');
  }
  let body: Record<string, unknown>;
  try {
    body = objectOf(await response.json());
  } catch {
    throw new Error('scanner_unavailable');
  }
  const result = objectOf(body.result);
  if (!scanId) {
    const id = typeof body.uuid === 'string' ? body.uuid : typeof result.uuid === 'string' ? result.uuid : null;
    if (!id) throw new Error('scanner_invalid');
    return { scanId: id, ready: false, blocked: false, categories: [], effectiveUrl: null, submitted: true };
  }
  const nestedScan = objectOf(result.scan);
  const task = objectOf(body.task ?? nestedScan.task ?? objectOf(body.data).task);
  const page = objectOf(body.page ?? result.page ?? nestedScan.page ?? objectOf(body.data).page);
  const verdicts = objectOf(body.verdicts ?? nestedScan.verdicts ?? objectOf(body.data).verdicts);
  const status = task.status ?? body.status ?? nestedScan.status;
  const normalizedStatus = typeof status === 'string' ? status.trim().toLowerCase() : '';
  if (normalizedStatus === 'failed') throw new Error('scanner_incomplete');
  if (['queued', 'running'].includes(normalizedStatus)) return pendingScan(scanId);
  if (normalizedStatus !== 'finished' || task.success !== true) throw new Error('scanner_incomplete');
  const rawOverall = verdicts.overall;
  const overall = objectOf(rawOverall);
  if (typeof overall.malicious !== 'boolean') {
    throw new Error('scanner_incomplete');
  }
  const categories = categoriesOf(overall.categories);
  const tags = overall.tags === undefined ? [] : categoriesOf(overall.tags);
  let phishing = false;
  if (typeof overall.phishing === 'boolean') phishing = overall.phishing;
  else if (overall.phishing !== undefined) {
    const signals = categoriesOf(overall.phishing);
    if (!signals) throw new Error('scanner_incomplete');
    phishing = signals.length > 0;
  }
  if (!categories || !tags) throw new Error('scanner_incomplete');
  const effective = page.url;
  if (typeof effective !== 'string') throw new Error('scanner_incomplete');
  let effectiveUrl: string;
  try {
    effectiveUrl = destinationUrl(effective);
  } catch {
    throw new Error('scanner_incomplete');
  }
  const prohibited = /adult|porn|nudity|gambl|malware|phish|weapons|illegal|drugs|hate|violence|fraud|scam/i;
  const blocked =
    overall.malicious === true ||
    phishing ||
    categories.some((category) => prohibited.test(category)) ||
    tags.some((tag) => prohibited.test(tag));
  return { scanId, ready: true, blocked, categories, effectiveUrl };
}

export interface Findings {
  scanId?: string;
  scanSubmittedAt?: string;
  scanAbandonedAt?: string;
  scanTimeoutRechecks?: number;
  scanInconclusiveAt?: string;
  scanInconclusiveRechecks?: number;
  chain?: string[];
  webRisk?: 'clear' | 'blocked';
  scanner?: 'clear' | 'blocked' | 'pending' | 'error';
  categories?: string[];
  error?: string;
  urlSecurity?: 'clear' | 'blocked' | 'pending' | 'error';
  screenedUrl?: string;
  attemptedAt?: string;
  lastCheckedAt?: string;
  nextAttemptAt?: string;
  attempts?: number;
  rescreenState?: Findings;
}

export interface ScreeningSummary {
  urlSecurity: 'clear' | 'blocked' | 'pending' | 'error';
  error: string | null;
  attemptedAt: string | null;
  lastCheckedAt: string | null;
  nextAttemptAt: string | null;
  attempts: number;
}

export function screeningSummary(findings: unknown): ScreeningSummary {
  const f = findings && typeof findings === 'object' ? (findings as Findings) : {};
  const current = f.rescreenState && typeof f.rescreenState === 'object' ? f.rescreenState : f;
  const urlSecurity = ['clear', 'blocked', 'pending', 'error'].includes(String(current.urlSecurity))
    ? (current.urlSecurity as ScreeningSummary['urlSecurity'])
    : 'pending';
  return {
    urlSecurity,
    error: typeof current.error === 'string' ? current.error : null,
    attemptedAt: typeof current.attemptedAt === 'string' ? current.attemptedAt : null,
    lastCheckedAt: typeof current.lastCheckedAt === 'string' ? current.lastCheckedAt : null,
    nextAttemptAt: typeof current.nextAttemptAt === 'string' ? current.nextAttemptAt : null,
    attempts: Number.isInteger(current.attempts) ? current.attempts! : 0,
  };
}

const SAFE_ERROR_CODES = new Set([
  'screening_daily_limit',
  'screening_unavailable',
  'webrisk_not_configured',
  'webrisk_unavailable',
  'webrisk_timeout',
  'scanner_not_configured',
  'scanner_unavailable',
  'scanner_invalid',
  'scanner_incomplete',
  'scanner_inconclusive',
  'scanner_timeout',
  'scanner_auth',
  'scanner_rate_limited',
  'scanner_destination_mismatch',
  'invalid_destination',
  'unsafe_dns',
  'destination_timeout',
  'destination_unavailable',
  'unsafe_redirect',
  'redirect_loop',
  'redirect_limit',
]);

function safeErrorCode(error: unknown): string {
  const message = error instanceof Error ? error.message : '';
  return SAFE_ERROR_CODES.has(message) ? message : 'screening_unavailable';
}

function nextUtcDay(now: number): number {
  const date = new Date(now);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1) + 5 * 60 * 1000 - now;
}

function retryDelay(code: string, attempts: number): number {
  if (code === 'screening_daily_limit') return nextUtcDay(Date.now());
  if (code === 'scanner_timeout' || code === 'scanner_inconclusive') return 60 * 60 * 1000;
  const boundedAttempt = Math.min(Math.max(attempts - 1, 0), 5);
  if (
    code === 'scanner_auth' ||
    code === 'scanner_rate_limited' ||
    code === 'scanner_not_configured' ||
    code === 'webrisk_not_configured' ||
    code.startsWith('destination_') ||
    code === 'unsafe_dns' ||
    code.startsWith('redirect_') ||
    code === 'invalid_destination'
  ) {
    return Math.min(6 * 60 * 60 * 1000, 15 * 60 * 1000 * 2 ** boundedAttempt);
  }
  return Math.min(6 * 60 * 60 * 1000, 5 * 60 * 1000 * 3 ** boundedAttempt);
}

function pollDelay(attempts: number): number {
  const minutes = [1, 2, 5, 10, 15][Math.min(Math.max(attempts, 0), 4)];
  return minutes * 60 * 1000;
}

export async function screen(
  url: string,
  previous: Findings = {},
  deps = { chain: redirectChain, risk: webRisk, scan: scanner },
): Promise<{ findings: Findings; blocked: boolean; ready: boolean }> {
  const now = Date.now();
  const attemptedAt = new Date(now).toISOString();
  const prior: Findings = previous && typeof previous === 'object' && previous.screenedUrl === url ? previous : {};
  const sameDestination = previous?.screenedUrl === url;
  const abandonedScanRecovery = Boolean(prior.scanId && prior.scanAbandonedAt) &&
    (prior.error === 'scanner_timeout' || prior.scanTimeoutRechecks === 0 ||
      (prior.error === 'scanner_inconclusive' && (prior.scanInconclusiveRechecks ?? 0) >= MAX_SCAN_INCONCLUSIVE_RECHECKS)) &&
    (prior.scanTimeoutRechecks ?? 0) < 1;
  const mustPoll = Boolean(prior.scanId) && ['pending', 'error'].includes(String(prior.scanner)) && (!prior.scanAbandonedAt || abandonedScanRecovery);
  const reuseRiskEvidence = mustPoll && prior.webRisk === 'clear' && prior.chain?.[0] === url;
  let chain: string[] | undefined;
  let webRiskClear = false;

  try {
    if (reuseRiskEvidence) {
      chain = prior.chain;
      webRiskClear = true;
    } else {
      chain = await deps.chain(url);
      for (const target of chain) {
        if (!(await deps.risk(target))) {
          return {
            findings: {
              ...prior,
              screenedUrl: url,
              chain,
              webRisk: 'blocked',
              scanner: prior.scanner === 'blocked' ? 'blocked' : prior.scanner,
              urlSecurity: 'blocked',
              scanTimeoutRechecks: undefined,
              error: undefined,
              attemptedAt,
              lastCheckedAt: attemptedAt,
              nextAttemptAt: undefined,
            },
            blocked: true,
            ready: false,
          };
        }
      }
      webRiskClear = true;
    }

    if (mustPoll) {
      const scanId = prior.scanId!;
      const result = await deps.scan(url, scanId);
      const scanTimeoutRechecks = abandonedScanRecovery ? (prior.scanTimeoutRechecks ?? 0) + 1 : prior.scanTimeoutRechecks;
      if (result.blocked) {
        return {
          findings: {
            ...prior,
            screenedUrl: url,
            chain,
            webRisk: 'clear',
            scanId: result.scanId,
            scanner: 'blocked',
            urlSecurity: 'blocked',
            scanTimeoutRechecks: undefined,
            categories: result.categories,
            error: undefined,
            attemptedAt,
            lastCheckedAt: attemptedAt,
            nextAttemptAt: undefined,
          },
          blocked: true,
          ready: false,
        };
      }
      if (result.inconclusive) {
        const rechecks = prior.scanInconclusiveAt ? (prior.scanInconclusiveRechecks ?? 0) + 1 : 0;
        const exhausted = Boolean(prior.scanInconclusiveAt) && rechecks >= MAX_SCAN_INCONCLUSIVE_RECHECKS;
        const attempts = (prior.attempts ?? 0) + 1;
        return {
          findings: {
            ...prior,
            screenedUrl: url,
            chain,
            webRisk: 'clear',
            scanId: result.scanId,
            scanTimeoutRechecks,
            scanner: 'error',
            urlSecurity: 'error',
            error: 'scanner_inconclusive',
            attemptedAt,
            lastCheckedAt: attemptedAt,
            attempts,
            scanInconclusiveAt: prior.scanInconclusiveAt ?? attemptedAt,
            scanInconclusiveRechecks: rechecks,
            scanAbandonedAt: exhausted ? attemptedAt : undefined,
            nextAttemptAt: new Date(now + (exhausted ? retryDelay('scanner_inconclusive', attempts) : pollDelay(rechecks))).toISOString(),
          },
          blocked: false,
          ready: false,
        };
      }
      if (result.ready) {
        if (reuseRiskEvidence) {
          const refreshedChain = await deps.chain(url);
          for (const target of refreshedChain) {
            if (!(await deps.risk(target))) {
              return {
                findings: {
                  ...prior,
                  screenedUrl: url,
                  chain: refreshedChain,
                  webRisk: 'blocked',
                  scanId: result.scanId,
                  scanner: 'clear',
                  urlSecurity: 'blocked',
                  categories: result.categories,
                  error: undefined,
                  attemptedAt,
                  lastCheckedAt: attemptedAt,
                  nextAttemptAt: undefined,
                },
                blocked: true,
                ready: false,
              };
            }
          }
          chain = refreshedChain;
          webRiskClear = true;
        }
        if (!chain || !result.effectiveUrl || !chain.includes(result.effectiveUrl)) {
          const attempts = (prior.attempts ?? 0) + 1;
          return {
            findings: {
              ...prior,
              screenedUrl: url,
              chain,
              webRisk: 'clear',
              scanId: result.scanId,
              scanner: 'error',
              urlSecurity: 'error',
              categories: result.categories,
              error: 'scanner_destination_mismatch',
              scanTimeoutRechecks: undefined,
              scanInconclusiveAt: undefined,
              scanInconclusiveRechecks: undefined,
              attemptedAt,
              attempts,
              nextAttemptAt: new Date(now + retryDelay('scanner_destination_mismatch', attempts)).toISOString(),
              scanAbandonedAt: attemptedAt,
            },
            blocked: false,
            ready: false,
          };
        }
        return {
          findings: {
            ...prior,
            screenedUrl: url,
            chain,
            webRisk: 'clear',
            scanId: result.scanId,
            scanner: 'clear',
            urlSecurity: 'clear',
            categories: result.categories,
            error: undefined,
            scanTimeoutRechecks: undefined,
            scanInconclusiveAt: undefined,
            scanInconclusiveRechecks: undefined,
            attemptedAt,
            lastCheckedAt: attemptedAt,
            nextAttemptAt: undefined,
            attempts: 0,
            scanAbandonedAt: undefined,
          },
          blocked: false,
          ready: true,
        };
      }

      const submittedAt = prior.scanSubmittedAt ? Date.parse(prior.scanSubmittedAt) : NaN;
      const scanAge = Number.isFinite(submittedAt) ? now - submittedAt : Infinity;
      if (scanAge > SCAN_POLL_TIMEOUT_MS) {
        const attempts = (prior.attempts ?? 0) + 1;
        return {
          findings: {
            ...prior,
            screenedUrl: url,
            chain,
            webRisk: 'clear',
            scanId: result.scanId,
            scanner: 'error',
            urlSecurity: 'error',
            error: 'scanner_timeout',
            scanTimeoutRechecks: scanTimeoutRechecks ?? 0,
            attemptedAt,
            attempts,
            nextAttemptAt: new Date(now + retryDelay('scanner_timeout', attempts)).toISOString(),
            scanAbandonedAt: attemptedAt,
          },
          blocked: false,
          ready: false,
        };
      }

      const attempts = (prior.attempts ?? 0) + 1;
      return {
        findings: {
          ...prior,
          screenedUrl: url,
          chain,
          webRisk: 'clear',
          scanId: result.scanId,
          scanner: 'pending',
          urlSecurity: 'pending',
          scanAbandonedAt: undefined,
          scanTimeoutRechecks,
          error: undefined,
          attemptedAt,
          attempts,
          scanSubmittedAt: prior.scanSubmittedAt ?? attemptedAt,
          nextAttemptAt: new Date(now + pollDelay(attempts)).toISOString(),
        },
        blocked: false,
        ready: false,
      };
    }

    const result = await deps.scan(url, undefined);
    if (!result.scanId || result.ready) throw new Error('scanner_invalid');
    return {
      findings: {
        ...prior,
        screenedUrl: url,
        chain,
        webRisk: 'clear',
        scanId: result.scanId,
        scanner: 'pending',
        urlSecurity: 'pending',
        scanSubmittedAt: attemptedAt,
        scanAbandonedAt: undefined,
        scanTimeoutRechecks: undefined,
        scanInconclusiveAt: undefined,
        scanInconclusiveRechecks: undefined,
        categories: result.categories,
        error: undefined,
        attemptedAt,
        attempts: prior.attempts ?? 0,
        nextAttemptAt: new Date(now + 60 * 1000).toISOString(),
      },
      blocked: false,
      ready: false,
    };
  } catch (error) {
    const code = safeErrorCode(error);
    const attempts = (sameDestination ? (prior.attempts ?? 0) : 0) + 1;
    return {
      findings: {
        ...prior,
        screenedUrl: url,
        ...(chain ? { chain } : {}),
        ...(webRiskClear ? { webRisk: 'clear' as const } : {}),
        scanner: prior.scanner === 'blocked' ? 'blocked' : 'error',
        urlSecurity: 'error',
        error: code,
        ...(abandonedScanRecovery ? { scanTimeoutRechecks: prior.scanTimeoutRechecks ?? 0 } : {}),
        ...(code === 'scanner_incomplete'
          ? { scanAbandonedAt: attemptedAt, scanTimeoutRechecks: undefined, scanInconclusiveAt: undefined, scanInconclusiveRechecks: undefined }
          : {}),
        attemptedAt,
        attempts,
        nextAttemptAt: new Date(now + retryDelay(code, attempts)).toISOString(),
      },
      blocked: false,
      ready: false,
    };
  }
}

export function screeningClear(f: Findings): boolean {
  return (
    f.webRisk === 'clear' &&
    f.scanner === 'clear' &&
    f.urlSecurity === 'clear' &&
    !f.error &&
    Boolean(f.chain?.length) &&
    Boolean(f.screenedUrl)
  );
}
