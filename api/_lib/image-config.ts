import { IMAGE_PREVIEW, previewDimensions } from "../../lib/image-preview-settings.ts";
export { previewDimensions };

export const IMAGE_LIMITS = Object.freeze({
  uploadBytes: 10 * 1024 * 1024,
  decodedPixels: 8_000_000,
  maxEdge: 8_192,
  previewMaxEdge: IMAGE_PREVIEW.maxEdge,
  previewScale: IMAGE_PREVIEW.scale,
  uploadPermitSeconds: 60,
  awaitingUploadMs: 10 * 60_000,
  queuedJobMs: 10 * 60_000,
  readyRetentionMs: 24 * 60 * 60_000,
  workerTimeoutMs: 90_000,
  leaseMs: 180_000,
  maxAttempts: 2,
  maxRendersPerJob: 3,
  maxArtifactsPerJobBytes: 128 * 1024 * 1024,
  maxPendingOwner: 1,
  maxPendingGlobal: 20,
  maxRetainedGlobal: 1_000,
  maxGuestDailyAttempts: 3,
  maxFreeDailyAttempts: 3,
  maxPaidMonthlyAttempts: 400,
  maxPaidSuccessfulJobs: 200,
  uploadBurstOwnerPerMinute: 5,
  uploadBurstIpPerMinute: 20,
  signedUrlSeconds: 60,
  maxSignedDownloadsPerMinute: 10,
  maxSignedDownloadsPerJobPerDay: 100,
  maxJsonBytes: 8 * 1024,
  guestCookieName: "iloveimg_image_guest",
  guestCookieMaxAgeSeconds: 7 * 24 * 60 * 60,
  freeVariableDailyUsdMicro: 250_000,
  freeVariableMonthlyUsdMicro: 5_000_000,
  allVariableDailyUsdMicro: 2_000_000,
  allVariableMonthlyUsdMicro: 30_000_000,
  defaultBlurStrength: 20,
  blurStrengthMax: 40,
  blurRadiusFractionAtMax: 0.03,
});

export interface ImageRuntimeConfig {
  siteOrigin: string;
  processingEnabled: boolean;
  reservationMicroUsd: number;
  renderReservationMicroUsd: number;
  cpuMicroUsdPerSecond: number;
  storageMicroUsdPerMiB: number;
  egressMicroUsdPerMiB: number;
}

// Public staging must not let anonymous visitors spend the test budget.
export function isStagingImageTester(userId: string | null, emailVerified: boolean, env: Record<string, string | undefined> = process.env): boolean {
  if (env.PREMIUM_DEPLOYMENT_ENVIRONMENT !== "staging") return true;
  const testers = (env.PREMIUM_CHECKOUT_ACCOUNT_ALLOWLIST ?? "").split(",").map((id) => id.trim()).filter((id) => id && id !== "*");
  return Boolean(userId && emailVerified && testers.includes(userId));
}

function positiveInteger(value: string | undefined): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export function getImageRuntimeConfig(env: Record<string, string | undefined> = process.env): ImageRuntimeConfig {
  const rawOrigin = env.PREMIUM_SITE_ORIGIN ?? env.BETTER_AUTH_URL;
  if (!rawOrigin) throw new Error("image_configuration_unavailable");
  let siteOrigin: string;
  try {
    const parsed = new URL(rawOrigin);
    if (!["https:", "http:"].includes(parsed.protocol) || parsed.pathname !== "/" || parsed.search || parsed.hash || parsed.username || parsed.password) throw new Error();
    siteOrigin = parsed.origin;
    if ((env.NODE_ENV === "production" || env.VERCEL === "1") && parsed.protocol !== "https:") throw new Error();
  } catch {
    throw new Error("image_configuration_unavailable");
  }

  const localTest = env.NODE_ENV === "test" && env.PREMIUM_TEST_MODE === "1";
  const reservationMicroUsd = positiveInteger(env.IMAGE_JOB_RESERVATION_USD_MICRO) ?? (localTest ? 1 : null);
  const renderReservationMicroUsd = positiveInteger(env.IMAGE_RENDER_RESERVATION_USD_MICRO) ?? (localTest ? 1 : null);
  const cpuMicroUsdPerSecond = positiveInteger(env.IMAGE_CPU_USD_MICRO_PER_SECOND) ?? (localTest ? 1 : null);
  const storageMicroUsdPerMiB = positiveInteger(env.IMAGE_STORAGE_USD_MICRO_PER_MIB) ?? (localTest ? 1 : null);
  const egressMicroUsdPerMiB = positiveInteger(env.IMAGE_EGRESS_USD_MICRO_PER_MIB) ?? (localTest ? 1 : null);
  if (!reservationMicroUsd || !renderReservationMicroUsd || !cpuMicroUsdPerSecond || !storageMicroUsdPerMiB || !egressMicroUsdPerMiB) {
    throw new Error("image_cost_configuration_unavailable");
  }

  return {
    siteOrigin,
    processingEnabled: env.PREMIUM_IMAGE_PROCESSING_ENABLED === "true",
    reservationMicroUsd,
    renderReservationMicroUsd,
    cpuMicroUsdPerSecond,
    storageMicroUsdPerMiB,
    egressMicroUsdPerMiB,
  };
}

export function blurRadiusForStrength(strength: number, width: number, height: number): number {
  if (!Number.isInteger(strength) || strength < 0 || strength > IMAGE_LIMITS.blurStrengthMax) throw new RangeError("invalid_blur_strength");
  if (strength === 0) return 0;
  return Math.max(1, Math.round(Math.max(width, height) * IMAGE_LIMITS.blurRadiusFractionAtMax * strength / IMAGE_LIMITS.blurStrengthMax));
}

export function estimateVariableCostMicroUsd({
  cpuSeconds,
  storageBytes,
  egressBytes,
  config,
}: {
  cpuSeconds: number;
  storageBytes: number;
  egressBytes: number;
  config: Pick<ImageRuntimeConfig, "cpuMicroUsdPerSecond" | "storageMicroUsdPerMiB" | "egressMicroUsdPerMiB">;
}): number {
  const mib = 1024 * 1024;
  return Math.ceil(Math.max(0, cpuSeconds) * config.cpuMicroUsdPerSecond)
    + Math.ceil(Math.max(0, storageBytes) / mib * config.storageMicroUsdPerMiB)
    + Math.ceil(Math.max(0, egressBytes) / mib * config.egressMicroUsdPerMiB);
}
