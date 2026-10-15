import { createHash, createHmac, randomUUID } from "node:crypto";
import type { Pool, PoolClient, QueryResultRow } from "pg";
import { getAccessSnapshot } from "./entitlements.ts";
import { getDatabasePool } from "./db.ts";
import { blurRadiusForStrength, estimateVariableCostMicroUsd, getImageRuntimeConfig, IMAGE_LIMITS, type ImageRuntimeConfig } from "./image-config.ts";
import { ImageApiError, type ImageOwner, imageBodyHash } from "./image-types.ts";
import { createImageStorage, type ImageStorage } from "./image-storage.ts";

type Db = Pool | PoolClient;

export interface ImageJobRecord extends QueryResultRow {
  id: string;
  owner_key: string;
  user_id: string | null;
  guest_owner_hash: string | null;
  action: "remove-background" | "blur-background";
  state: "awaiting_upload" | "queued" | "processing" | "ready" | "failed" | "expired";
  create_idempotency_key: string;
  upload_key: string;
  upload_expires_at: Date;
  awaiting_upload_expires_at: Date;
  upload_content_type: string | null;
  job_expires_at: Date | null;
  canonical_key: string | null;
  canonical_sha256: string | null;
  input_bytes: number | null;
  source_width: number | null;
  source_height: number | null;
  preview_source_key: string | null;
  preview_key: string | null;
  client_preview: boolean;
  preview_mask_key: string | null;
  full_mask_key: string | null;
  preview_bytes: number | null;
  preview_width: number | null;
  preview_height: number | null;
  attempts: number;
  lease_token: string | null;
  lease_until: Date | null;
  safe_error_code: string | null;
  artifact_bytes: number;
  financial_reservation_micro_usd: number;
  financial_actual_micro_usd: number;
  free_budget: boolean;
  budget_day: Date;
  budget_month: Date;
}

const SUPPORTED_CONTENT_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

async function transaction<T>(pool: Pool, work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL statement_timeout = '5s'");
    const result = await work(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function utcMonth(date: Date): string {
  return `${date.toISOString().slice(0, 7)}-01`;
}

function capFor(scope: "free" | "all", period: "day" | "month") {
  if (scope === "free") return period === "day" ? IMAGE_LIMITS.freeVariableDailyUsdMicro : IMAGE_LIMITS.freeVariableMonthlyUsdMicro;
  return period === "day" ? IMAGE_LIMITS.allVariableDailyUsdMicro : IMAGE_LIMITS.allVariableMonthlyUsdMicro;
}

async function reserveBudget(db: Db, scope: "free" | "all", day: string, month: string, amount: number): Promise<void> {
  for (const [period, start] of [["day", day], ["month", month]] as const) {
    await db.query(
      `INSERT INTO image_budget_periods (scope, period_kind, period_start)
       VALUES ($1, $2, $3::date) ON CONFLICT DO NOTHING`,
      [scope, period, start],
    );
    const current = await db.query<{ reserved_micro_usd: string; spent_micro_usd: string }>(
      `SELECT reserved_micro_usd, spent_micro_usd
         FROM image_budget_periods WHERE scope = $1 AND period_kind = $2 AND period_start = $3::date
         FOR UPDATE`,
      [scope, period, start],
    );
    const row = current.rows[0];
    if (!row || Number(row.reserved_micro_usd) + Number(row.spent_micro_usd) + amount > capFor(scope, period)) {
      throw new ImageApiError(429, "image_budget_exhausted", "Image processing has reached its current budget. Try again after the reset.", period === "day" ? 3600 : 86400);
    }
    await db.query(
      `UPDATE image_budget_periods SET reserved_micro_usd = reserved_micro_usd + $4, updated_at = now()
        WHERE scope = $1 AND period_kind = $2 AND period_start = $3::date`,
      [scope, period, start, amount],
    );
  }
}

async function spendBudgetNow(db: Db, scope: "free" | "all", day: string, month: string, amount: number): Promise<void> {
  for (const [period, start] of [["day", day], ["month", month]] as const) {
    await db.query(
      `INSERT INTO image_budget_periods (scope, period_kind, period_start)
       VALUES ($1, $2, $3::date) ON CONFLICT DO NOTHING`,
      [scope, period, start],
    );
    const current = await db.query<{ reserved_micro_usd: string; spent_micro_usd: string }>(
      `SELECT reserved_micro_usd, spent_micro_usd
         FROM image_budget_periods WHERE scope = $1 AND period_kind = $2 AND period_start = $3::date
         FOR UPDATE`,
      [scope, period, start],
    );
    const row = current.rows[0];
    if (!row || Number(row.reserved_micro_usd) + Number(row.spent_micro_usd) + amount > capFor(scope, period)) {
      throw new ImageApiError(429, "image_budget_exhausted", "Image processing has reached its current budget. Try again after the reset.", period === "day" ? 3600 : 86400);
    }
    await db.query(
      `UPDATE image_budget_periods SET spent_micro_usd = spent_micro_usd + $4, updated_at = now()
        WHERE scope = $1 AND period_kind = $2 AND period_start = $3::date`,
      [scope, period, start, amount],
    );
  }
}

async function releaseBudget(db: Db, scope: "free" | "all", day: Date | string, month: Date | string, reserved: number, actual: number): Promise<boolean> {
  const actualSettled = Math.min(reserved, Math.max(0, actual));
  const breached = actual > reserved;
  const dayValue = typeof day === "string" ? day : utcDay(day);
  const monthValue = typeof month === "string" ? month : utcMonth(month);
  for (const [period, start] of [["day", dayValue], ["month", monthValue]] as const) {
    await db.query(
      `UPDATE image_budget_periods
          SET reserved_micro_usd = GREATEST(0, reserved_micro_usd - $4),
              spent_micro_usd = spent_micro_usd + $5,
              updated_at = now()
        WHERE scope = $1 AND period_kind = $2 AND period_start = $3::date`,
      [scope, period, start, reserved, actualSettled],
    );
  }
  if (breached) {
    await db.query("UPDATE image_admission_state SET cost_breach = true, updated_at = now() WHERE singleton = true");
    await db.query("UPDATE service_health SET image_circuit_open = true, updated_at = now() WHERE singleton = true");
  }
  return breached;
}

async function assertImageServiceReady(db: Db, config: ImageRuntimeConfig): Promise<void> {
  if (!config.processingEnabled) throw new ImageApiError(503, "image_processing_paused", "Image processing is temporarily unavailable. Try again shortly.");
  const health = await db.query<{ parent_heartbeat_at: Date; image_ready: boolean; image_circuit_open: boolean }>(
    `SELECT parent_heartbeat_at, image_ready, image_circuit_open FROM service_health WHERE singleton = true`,
  );
  const row = health.rows[0];
  const admission = await db.query<{ cost_breach: boolean }>("SELECT cost_breach FROM image_admission_state WHERE singleton = true");
  if (!row || Date.now() - new Date(row.parent_heartbeat_at).getTime() > 90_000 || !row.image_ready || row.image_circuit_open || admission.rows[0]?.cost_breach) {
    throw new ImageApiError(503, "image_worker_unavailable", "Image processing is temporarily unavailable. Try again shortly.");
  }
}

async function touchRateCounter(
  db: Db,
  ownerKey: string,
  scope: "create_minute" | "create_ip_minute" | "download_minute" | "download_job_day",
  scopeKey: string,
  maxRequests: number,
  windowMs: number,
  now: Date,
): Promise<void> {
  const current = await db.query<{ window_start: Date; request_count: number }>(
    `INSERT INTO image_rate_counters (owner_key, scope, scope_key, window_start, request_count)
     VALUES ($1, $2, $3, $4, 1)
     ON CONFLICT (owner_key, scope, scope_key) DO UPDATE SET
       window_start = CASE WHEN image_rate_counters.window_start <= $4::timestamptz - ($5::int * interval '1 millisecond') THEN $4 ELSE image_rate_counters.window_start END,
       request_count = CASE WHEN image_rate_counters.window_start <= $4::timestamptz - ($5::int * interval '1 millisecond') THEN 1 ELSE image_rate_counters.request_count + 1 END,
       updated_at = now()
     RETURNING window_start, request_count`,
    [ownerKey, scope, scopeKey, now, windowMs],
  );
  if ((current.rows[0]?.request_count ?? maxRequests + 1) > maxRequests) {
    throw new ImageApiError(429, "image_rate_limited", "Too many image requests. Wait briefly and try again.", Math.max(1, Math.ceil(windowMs / 1000)));
  }
}

async function premiumEntitlement(db: Db, userId: string, now: Date) {
  const access = await getAccessSnapshot(db, userId, now);
  if (access.premiumActive && !access.accessFresh) {
    throw new ImageApiError(503, "access_verification_stale", "Your Premium access is being checked. Try again shortly.", 30);
  }
  if (!access.premiumActive) return null;
  const result = await db.query<{ period_index: number; quota: number; consumed: number; reserved: number; attempt_count: number }>(
    `SELECT period_index, quota, consumed, reserved, attempt_count
       FROM entitlement_periods
      WHERE user_id = $1 AND period_end > $2
      ORDER BY period_start DESC
      LIMIT 1 FOR UPDATE`,
    [userId, now],
  );
  const period = result.rows[0];
  if (!period) throw new ImageApiError(503, "entitlement_period_unavailable", "Your Premium usage could not be checked. Try again shortly.");
  return { ...access, period };
}

async function releaseJobAllowance(db: Db, jobId: string, consume: boolean, settledMicroUsd = 0): Promise<void> {
  const reservation = await db.query<{ state: string; user_id: string | null; period_index: number | null }>(
    `SELECT state, user_id, period_index FROM usage_reservations WHERE job_id = $1 FOR UPDATE`,
    [jobId],
  );
  const row = reservation.rows[0];
  if (!row || row.state !== "reserved") return;
  if (row.user_id !== null && row.period_index !== null) {
    await db.query(
      `UPDATE entitlement_periods
          SET reserved = GREATEST(0, reserved - 1),
              consumed = consumed + CASE WHEN $3 THEN 1 ELSE 0 END,
              updated_at = now()
        WHERE user_id = $1 AND period_index = $2`,
      [row.user_id, row.period_index, consume],
    );
  }
  await db.query(
    `UPDATE usage_reservations SET state = $2, settled_micro_usd = $3, settled_at = now() WHERE job_id = $1`,
    [jobId, consume ? "consumed" : "released", settledMicroUsd],
  );
}

async function reserveImageOperation(db: Db, ownerKey: string, operation: string, idempotencyKey: string, bodyHash: string, resourceId: string): Promise<boolean> {
  await db.query(
    `INSERT INTO image_operations (owner_key, operation, idempotency_key, body_hash, resource_id)
     VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING`,
    [ownerKey, operation, idempotencyKey, bodyHash, resourceId],
  );
  const stored = await db.query<{ body_hash: string; resource_id: string }>(
    `SELECT body_hash, resource_id FROM image_operations
      WHERE owner_key = $1 AND operation = $2 AND idempotency_key = $3 FOR UPDATE`,
    [ownerKey, operation, idempotencyKey],
  );
  const operationRow = stored.rows[0];
  if (!operationRow || operationRow.body_hash.trim() !== bodyHash || operationRow.resource_id !== resourceId) {
    throw new ImageApiError(409, "idempotency_conflict", "This operation key was already used with different details.");
  }
  return true;
}

export async function createImageJob({
  owner,
  action,
  idempotencyKey,
  trustedClientIp = null,
  pool = getDatabasePool(),
  storage = createImageStorage(),
  config = getImageRuntimeConfig(),
  now = new Date(),
}: {
  owner: ImageOwner;
  action: "remove-background" | "blur-background";
  idempotencyKey: string;
  trustedClientIp?: string | null;
  pool?: Pool;
  storage?: ImageStorage;
  config?: ImageRuntimeConfig;
  now?: Date;
}) {
  if (action !== "remove-background" && action !== "blur-background") throw new ImageApiError(400, "invalid_action", "Choose background removal or background blur.");
  const bodyHash = imageBodyHash({ action });
  const reservation = await transaction(pool, async (client) => {
    const existing = await client.query<ImageJobRecord>(
      `SELECT * FROM image_jobs WHERE owner_key = $1 AND create_idempotency_key = $2 FOR UPDATE`,
      [owner.ownerKey, idempotencyKey],
    );
    if (existing.rows[0]) {
      const job = existing.rows[0];
      if (job.create_body_hash.trim() !== bodyHash) throw new ImageApiError(409, "idempotency_conflict", "This create key was already used with different details.");
      if (job.state !== "awaiting_upload" || job.awaiting_upload_expires_at <= now) throw new ImageApiError(409, "job_not_uploadable", "This upload can no longer be continued. Start a new image after the current job is cleared.");
      if (job.upload_expires_at <= now) throw new ImageApiError(410, "upload_permit_expired", "The upload window expired. Cancel this job and start a new image.");
      return { job, existing: true };
    }

    await assertImageServiceReady(client, config);
    const state = await client.query<{ pending_count: number; retained_count: number }>(
      `SELECT pending_count, retained_count FROM image_admission_state WHERE singleton = true FOR UPDATE`,
    );
    const admission = state.rows[0];
    if (!admission) throw new ImageApiError(503, "image_service_unavailable", "Image processing is temporarily unavailable. Try again shortly.");
    if (admission.pending_count >= IMAGE_LIMITS.maxPendingGlobal) throw new ImageApiError(429, "image_queue_full", "Image processing is busy. Try again shortly.", 30);
    if (admission.retained_count >= IMAGE_LIMITS.maxRetainedGlobal) throw new ImageApiError(429, "image_retention_full", "Image processing is busy. Try again later.", 300);

    await touchRateCounter(client, owner.ownerKey, "create_minute", "", IMAGE_LIMITS.uploadBurstOwnerPerMinute, 60_000, now);
    if (trustedClientIp) {
      const ipHash = createHmac("sha256", process.env.BETTER_AUTH_SECRET ?? "image-ip-rate-key-unavailable").update(trustedClientIp).digest("hex");
      await touchRateCounter(client, `ip:${ipHash}`, "create_ip_minute", "", IMAGE_LIMITS.uploadBurstIpPerMinute, 60_000, now);
    }
    const today = utcDay(now);
    await client.query(
      `INSERT INTO image_owner_limits (owner_key, window_start, create_attempts, image_attempts)
       VALUES ($1, $2::date, 0, 0)
       ON CONFLICT (owner_key) DO NOTHING`,
      [owner.ownerKey, today],
    );
    const limitResult = await client.query<{ window_start: Date; create_attempts: number; image_attempts: number }>(
      `SELECT window_start, create_attempts, image_attempts FROM image_owner_limits WHERE owner_key = $1 FOR UPDATE`,
      [owner.ownerKey],
    );
    const limits = limitResult.rows[0];
    if (limits && utcDay(new Date(limits.window_start)) < today) {
      await client.query(
        `UPDATE image_owner_limits SET window_start = $2::date, create_attempts = 0, image_attempts = 0, updated_at = now() WHERE owner_key = $1`,
        [owner.ownerKey, today],
      );
    }
    const entitlement = owner.userId ? await premiumEntitlement(client, owner.userId, now) : null;
    const isPaid = Boolean(entitlement);
    if (!isPaid) {
      const attemptCount = utcDay(new Date(limits?.window_start ?? today)) < today ? 0 : Number(limits?.image_attempts ?? 0);
      if (attemptCount >= IMAGE_LIMITS.maxFreeDailyAttempts) throw new ImageApiError(429, "free_daily_limit", "You have reached today’s free image limit. Try again after the reset.", 86400);
      await client.query(
        `UPDATE image_owner_limits SET image_attempts = CASE WHEN window_start = $2::date THEN image_attempts + 1 ELSE 1 END,
                create_attempts = CASE WHEN window_start = $2::date THEN create_attempts + 1 ELSE 1 END, updated_at = now()
          WHERE owner_key = $1`,
        [owner.ownerKey, today],
      );
    } else {
      if (!entitlement || entitlement.period.attempt_count >= IMAGE_LIMITS.maxPaidMonthlyAttempts) {
        throw new ImageApiError(429, "paid_attempt_limit", "You have reached this month’s image processing limit. Try again after the reset.", 86400);
      }
      if (entitlement.period.consumed + entitlement.period.reserved >= entitlement.period.quota) {
        throw new ImageApiError(429, "paid_success_limit", "You have used this month’s Premium image allowance. Try again after the reset.", 86400);
      }
      await client.query(
        `UPDATE entitlement_periods SET reserved = reserved + 1, attempt_count = attempt_count + 1, updated_at = now()
          WHERE user_id = $1 AND period_index = $2`,
        [owner.userId, entitlement.period.period_index],
      );
    }

    const day = today;
    const month = utcMonth(now);
    await reserveBudget(client, "all", day, month, config.reservationMicroUsd);
    if (!isPaid) await reserveBudget(client, "free", day, month, config.reservationMicroUsd);

    const jobId = randomUUID();
    const uploadKey = `image-jobs/${jobId}/upload`;
    const permitExpires = new Date(now.getTime() + IMAGE_LIMITS.uploadPermitSeconds * 1_000);
    const awaitingExpires = new Date(now.getTime() + IMAGE_LIMITS.awaitingUploadMs);
    try {
      await client.query(
        `INSERT INTO image_jobs (
           id, owner_key, user_id, guest_owner_hash, action, state,
           create_idempotency_key, create_body_hash, upload_key, upload_expires_at,
           awaiting_upload_expires_at, upload_content_type, financial_reservation_micro_usd,
           free_budget, budget_day, budget_month
         ) VALUES ($1, $2, $3, $4, $5, 'awaiting_upload', $6, $7, $8, $9, $10, NULL, $11, $12, $13, $14)`,
        [jobId, owner.ownerKey, owner.userId, owner.guestOwnerHash, action, idempotencyKey, bodyHash, uploadKey,
          permitExpires, awaitingExpires, config.reservationMicroUsd, !isPaid, day, month],
      );
    } catch (error) {
      const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
      if (code === "23505") throw new ImageApiError(409, "pending_job_exists", "Finish or cancel your current image before starting another.");
      throw error;
    }
    await client.query(
      `INSERT INTO image_artifacts (object_key, job_id, kind, bytes, delete_after)
       VALUES ($1, $2, 'upload', 0, $3)`,
      [uploadKey, jobId, permitExpires],
    );
    await client.query(
      `UPDATE image_admission_state SET pending_count = pending_count + 1, retained_count = retained_count + 1, updated_at = now()
        WHERE singleton = true`,
    );
    if (isPaid && entitlement) {
      await client.query(
        `INSERT INTO usage_reservations (id, job_id, owner_key, user_id, period_index, state, reserved_micro_usd)
         VALUES ($1, $2, $3, $4, $5, 'reserved', $6)`,
        [randomUUID(), jobId, owner.ownerKey, owner.userId, entitlement.period.period_index, config.reservationMicroUsd],
      );
    }
    const created = await client.query<ImageJobRecord>("SELECT * FROM image_jobs WHERE id = $1", [jobId]);
    return { job: created.rows[0], existing: false };
  });

  let upload: { url: string; fields: Record<string, string> };
  try {
    upload = await storage.createUpload(reservation.job.upload_key);
  } catch {
    if (!reservation.existing) await abandonImageJob(reservation.job.id, { pool, now, actualMicroUsd: 0 });
    throw new ImageApiError(503, "image_storage_unavailable", "Image storage is temporarily unavailable. Try again shortly.");
  }
  return {
    jobId: reservation.job.id,
    upload: { ...upload, expiresAt: reservation.job.upload_expires_at.toISOString() },
    expiresAt: reservation.job.awaiting_upload_expires_at.toISOString(),
  };
}

async function abandonImageJob(jobId: string, { pool = getDatabasePool(), now = new Date(), actualMicroUsd = 0 } = {}) {
  await transaction(pool, async (client) => {
    const result = await client.query<ImageJobRecord>("SELECT * FROM image_jobs WHERE id = $1 FOR UPDATE", [jobId]);
    const job = result.rows[0];
    if (!job || job.state !== "awaiting_upload") return;
    await client.query(
      `UPDATE image_jobs SET state = 'failed', safe_error_code = 'storage_unavailable', terminal_at = $2,
              financial_actual_micro_usd = $3, updated_at = now() WHERE id = $1`,
      [jobId, now, Math.min(Number(job.financial_reservation_micro_usd), actualMicroUsd)],
    );
    await client.query("UPDATE image_admission_state SET pending_count = GREATEST(0, pending_count - 1), updated_at = now() WHERE singleton = true");
    await releaseJobAllowance(client, jobId, false);
    await releaseBudget(client, "all", job.budget_day, job.budget_month, Number(job.financial_reservation_micro_usd), actualMicroUsd);
    if (job.free_budget) await releaseBudget(client, "free", job.budget_day, job.budget_month, Number(job.financial_reservation_micro_usd), actualMicroUsd);
    await enqueueJobObjectsForDeletion(client, jobId, now);
  });
}

async function rejectAwaitingImageJob(jobId: string, safeCode: string, { pool = getDatabasePool(), now = new Date(), config = getImageRuntimeConfig() } = {}) {
  await transaction(pool, async (client) => {
    const result = await client.query<ImageJobRecord>("SELECT * FROM image_jobs WHERE id = $1 FOR UPDATE", [jobId]);
    const job = result.rows[0];
    if (!job || job.state !== "awaiting_upload") return;
    const artifactResult = await client.query<{ total: string }>(
      "SELECT COALESCE(sum(bytes), 0) AS total FROM image_artifacts WHERE job_id = $1 AND deleted_at IS NULL",
      [jobId],
    );
    const actual = estimateVariableCostMicroUsd({ cpuSeconds: 0, storageBytes: Number(artifactResult.rows[0]?.total ?? 0), egressBytes: 0, config });
    await client.query(
      `UPDATE image_jobs SET state = 'failed', safe_error_code = $2, terminal_at = $3,
              financial_actual_micro_usd = $4, updated_at = now() WHERE id = $1`,
      [jobId, safeCode, now, Math.min(Number(job.financial_reservation_micro_usd), actual)],
    );
    await client.query("UPDATE image_admission_state SET pending_count = GREATEST(0, pending_count - 1), updated_at = now() WHERE singleton = true");
    await releaseJobAllowance(client, jobId, false, actual);
    await settleJobFinancials(client, job, actual);
    await enqueueJobObjectsForDeletion(client, jobId, now);
  });
}

export async function submitImageJob({
  owner,
  jobId,
  idempotencyKey,
  pool = getDatabasePool(),
  storage = createImageStorage(),
  now = new Date(),
}: {
  owner: ImageOwner;
  jobId: string;
  idempotencyKey: string;
  pool?: Pool;
  storage?: ImageStorage;
  now?: Date;
}) {
  const bodyHash = imageBodyHash({ jobId });
  const prior = await transaction(pool, async (client) => {
    const result = await client.query<ImageJobRecord>("SELECT * FROM image_jobs WHERE id = $1 AND owner_key = $2 FOR UPDATE", [jobId, owner.ownerKey]);
    const job = result.rows[0];
    if (!job) throw new ImageApiError(404, "job_not_found", "This image job could not be found.");
    const exists = await client.query<{ body_hash: string }>(
      `SELECT body_hash FROM image_operations WHERE owner_key = $1 AND operation = 'submit' AND idempotency_key = $2 FOR UPDATE`,
      [owner.ownerKey, idempotencyKey],
    );
    if (exists.rows[0]) {
      if (exists.rows[0].body_hash.trim() !== bodyHash) throw new ImageApiError(409, "idempotency_conflict", "This operation key was already used with different details.");
      return { job, alreadySubmitted: true };
    }
    if (job.state !== "awaiting_upload") throw new ImageApiError(409, "job_not_uploadable", "This image can no longer be uploaded.");
    if (job.awaiting_upload_expires_at <= now) throw new ImageApiError(410, "job_expired", "The upload window expired. Start a new image.");
    return { job, alreadySubmitted: false };
  });
  if (prior.alreadySubmitted) return { jobId, state: prior.job.state };

  const uploaded = await storage.head(prior.job.upload_key);
  if (!uploaded) throw new ImageApiError(409, "upload_missing", "Upload the image before continuing.");
  if (uploaded.bytes > IMAGE_LIMITS.uploadBytes) {
    await rejectAwaitingImageJob(jobId, "image_too_large", { pool, now });
    throw new ImageApiError(413, "upload_too_large", "Choose an image smaller than 10 MiB.");
  }
  if (uploaded.bytes < 1 || !uploaded.contentType || !SUPPORTED_CONTENT_TYPES.has(uploaded.contentType)) {
    await rejectAwaitingImageJob(jobId, "unsupported_file", { pool, now });
    throw new ImageApiError(400, "unsupported_file", "Choose a static JPG, PNG, or WebP image.");
  }
  if (uploaded.lastModified && uploaded.lastModified > prior.job.upload_expires_at) {
    await rejectAwaitingImageJob(jobId, "upload_permit_expired", { pool, now });
    throw new ImageApiError(410, "upload_permit_expired", "The upload permit expired. Cancel this job and start a new image.");
  }

  return transaction(pool, async (client) => {
    const locked = await client.query<ImageJobRecord>("SELECT * FROM image_jobs WHERE id = $1 AND owner_key = $2 FOR UPDATE", [jobId, owner.ownerKey]);
    const job = locked.rows[0];
    if (!job) throw new ImageApiError(404, "job_not_found", "This image job could not be found.");
    const exists = await client.query<{ body_hash: string }>(
      `SELECT body_hash FROM image_operations WHERE owner_key = $1 AND operation = 'submit' AND idempotency_key = $2 FOR UPDATE`,
      [owner.ownerKey, idempotencyKey],
    );
    if (exists.rows[0]) {
      if (exists.rows[0].body_hash.trim() !== bodyHash) throw new ImageApiError(409, "idempotency_conflict", "This operation key was already used with different details.");
      return { jobId, state: job.state };
    }
    if (job.state !== "awaiting_upload") throw new ImageApiError(409, "job_not_uploadable", "This image can no longer be uploaded.");
    const artifactTotal = await client.query<{ total: string }>("SELECT COALESCE(sum(bytes), 0) AS total FROM image_artifacts WHERE job_id = $1 AND deleted_at IS NULL", [jobId]);
    if (Number(artifactTotal.rows[0]?.total ?? 0) + uploaded.bytes > IMAGE_LIMITS.maxArtifactsPerJobBytes) {
      throw new ImageApiError(413, "artifact_limit_exceeded", "This image exceeds the allowed storage limit.");
    }
    await client.query(
      `UPDATE image_artifacts SET bytes = $2, delete_after = $3
        WHERE object_key = $1 AND job_id = $4 AND kind = 'upload' AND deleted_at IS NULL`,
      [job.upload_key, uploaded.bytes, job.upload_expires_at, jobId],
    );
    await client.query("UPDATE image_jobs SET state = 'queued', due_at = $2, upload_content_type = $3, input_bytes = $4, updated_at = now() WHERE id = $1", [jobId, now, uploaded.contentType, uploaded.bytes]);
    await reserveImageOperation(client, owner.ownerKey, "submit", idempotencyKey, bodyHash, jobId);
    return { jobId, state: "queued" as const };
  });
}

export async function getImageJobStatus({
  owner,
  jobId,
  renderId,
  pool = getDatabasePool(),
  now = new Date(),
}: {
  owner: ImageOwner;
  jobId: string;
  renderId?: string;
  pool?: Pool;
  now?: Date;
}) {
  const result = await pool.query<ImageJobRecord>("SELECT * FROM image_jobs WHERE id = $1 AND owner_key = $2", [jobId, owner.ownerKey]);
  const job = result.rows[0];
  if (!job) throw new ImageApiError(404, "job_not_found", "This image job could not be found.");
  if (job.job_expires_at && job.job_expires_at <= now) throw new ImageApiError(410, "job_expired", "This image has expired. Upload it again to continue.");
  let render: Record<string, unknown> | null = null;
  if (renderId) {
    const renderResult = await pool.query<{ id: string; state: string; safe_error_code: string | null }>(
      "SELECT id, state, safe_error_code FROM image_renders WHERE id = $1 AND job_id = $2 AND owner_key = $3",
      [renderId, jobId, owner.ownerKey],
    );
    const row = renderResult.rows[0];
    if (!row) throw new ImageApiError(404, "render_not_found", "This image output could not be found.");
    render = { renderId: row.id, state: row.state, errorCode: row.safe_error_code };
  }
  return {
    jobId: job.id,
    state: job.state,
    action: job.action,
    previewUrl: null,
    previewAvailable: job.state === "ready",
    clientPreview: job.client_preview,
    previewDimensions: job.preview_width && job.preview_height ? { width: job.preview_width, height: job.preview_height } : null,
    hdDimensions: job.source_width && job.source_height ? { width: job.source_width, height: job.source_height } : null,
    expiresAt: job.job_expires_at?.toISOString() ?? null,
    errorCode: job.safe_error_code,
    ...(render ? { render } : {}),
  };
}

async function enqueueJobObjectsForDeletion(client: PoolClient, jobId: string, now: Date): Promise<void> {
  await client.query(
    `INSERT INTO image_delete_queue (object_key, job_id, due_at)
     SELECT object_key, job_id, CASE WHEN kind = 'upload' THEN GREATEST(delete_after, $2) ELSE $2 END
       FROM image_artifacts WHERE job_id = $1 AND deleted_at IS NULL
     ON CONFLICT (object_key) DO UPDATE SET due_at = LEAST(image_delete_queue.due_at, EXCLUDED.due_at)`,
    [jobId, now],
  );
}

async function settleJobFinancials(client: PoolClient, job: ImageJobRecord, actual: number): Promise<void> {
  const reservation = Number(job.financial_reservation_micro_usd);
  const boundedActual = Math.min(reservation, Math.max(Number(job.financial_actual_micro_usd), actual));
  const breached = await releaseBudget(client, "all", job.budget_day, job.budget_month, reservation, boundedActual);
  if (job.free_budget) await releaseBudget(client, "free", job.budget_day, job.budget_month, reservation, boundedActual);
  await client.query("UPDATE image_jobs SET financial_actual_micro_usd = $2 WHERE id = $1", [job.id, boundedActual]);
  if (breached) await enqueueJobObjectsForDeletion(client, job.id, new Date());
}

export async function cancelImageJob({
  owner,
  jobId,
  idempotencyKey,
  pool = getDatabasePool(),
  config = getImageRuntimeConfig(),
  now = new Date(),
}: {
  owner: ImageOwner;
  jobId: string;
  idempotencyKey: string;
  pool?: Pool;
  config?: ImageRuntimeConfig;
  now?: Date;
}) {
  const bodyHash = imageBodyHash({ jobId });
  return transaction(pool, async (client) => {
    const result = await client.query<ImageJobRecord>("SELECT * FROM image_jobs WHERE id = $1 AND owner_key = $2 FOR UPDATE", [jobId, owner.ownerKey]);
    const job = result.rows[0];
    if (!job) throw new ImageApiError(404, "job_not_found", "This image job could not be found.");
    const prior = await client.query<{ body_hash: string }>(
      `SELECT body_hash FROM image_operations WHERE owner_key = $1 AND operation = 'cancel' AND idempotency_key = $2 FOR UPDATE`,
      [owner.ownerKey, idempotencyKey],
    );
    if (prior.rows[0]) {
      if (prior.rows[0].body_hash.trim() !== bodyHash) throw new ImageApiError(409, "idempotency_conflict", "This operation key was already used with different details.");
      return { jobId, state: job.state };
    }
    if (job.state === "processing") throw new ImageApiError(409, "job_already_processing", "This image is already being processed and cannot be cancelled.");
    if (job.state !== "queued" && job.state !== "awaiting_upload") throw new ImageApiError(409, "job_not_cancellable", "This image can no longer be cancelled.");
    await reserveImageOperation(client, owner.ownerKey, "cancel", idempotencyKey, bodyHash, jobId);
    await client.query(
      `UPDATE image_jobs SET state = 'failed', safe_error_code = 'cancelled', terminal_at = $2, updated_at = now() WHERE id = $1`,
      [jobId, now],
    );
    await client.query("UPDATE image_admission_state SET pending_count = GREATEST(0, pending_count - 1), updated_at = now() WHERE singleton = true");
    await releaseJobAllowance(client, jobId, false);
    const artifactResult = await client.query<{ total: string }>("SELECT COALESCE(sum(bytes), 0) AS total FROM image_artifacts WHERE job_id = $1 AND deleted_at IS NULL", [jobId]);
    const actual = estimateVariableCostMicroUsd({ cpuSeconds: 0, storageBytes: Number(artifactResult.rows[0]?.total ?? 0), egressBytes: 0, config });
    await settleJobFinancials(client, job, actual);
    await enqueueJobObjectsForDeletion(client, jobId, now);
    return { jobId, state: "failed" as const };
  });
}

export async function claimGuestImageJob({
  owner,
  jobId,
  idempotencyKey,
  pool = getDatabasePool(),
  now = new Date(),
}: {
  owner: ImageOwner;
  jobId: string;
  idempotencyKey: string;
  pool?: Pool;
  now?: Date;
}) {
  if (!owner.userId || !owner.guestProofHash) throw new ImageApiError(401, "sign_in_required", "Sign in on this device to save this image to your account.");
  const bodyHash = imageBodyHash({ jobId });
  return transaction(pool, async (client) => {
    const result = await client.query<ImageJobRecord>("SELECT * FROM image_jobs WHERE id = $1 FOR UPDATE", [jobId]);
    const job = result.rows[0];
    if (!job) throw new ImageApiError(404, "job_not_found", "This image job could not be found.");
    if (job.job_expires_at && job.job_expires_at <= now) throw new ImageApiError(410, "job_expired", "This image has expired. Upload it again to continue.");
    if (job.owner_key !== owner.ownerKey) {
      if (!job.guest_owner_hash || job.guest_owner_hash !== owner.guestProofHash || job.user_id !== null) {
        throw new ImageApiError(404, "job_not_found", "This image job could not be found.");
      }
      try {
        await client.query("UPDATE image_jobs SET owner_key = $2, user_id = $3, guest_owner_hash = NULL, updated_at = now() WHERE id = $1", [jobId, owner.ownerKey, owner.userId]);
      } catch (error) {
        const code = error && typeof error === "object" && "code" in error ? String(error.code) : "";
        if (code === "23505") throw new ImageApiError(409, "pending_job_exists", "Finish or cancel your current image before claiming this one.");
        throw error;
      }
    }
    await reserveImageOperation(client, owner.ownerKey, "claim", idempotencyKey, bodyHash, jobId);
    return { jobId, claimed: true };
  });
}

export async function admitImageRender({
  owner,
  jobId,
  strength,
  idempotencyKey,
  pool = getDatabasePool(),
  config = getImageRuntimeConfig(),
  now = new Date(),
}: {
  owner: ImageOwner;
  jobId: string;
  strength: number;
  idempotencyKey: string;
  pool?: Pool;
  config?: ImageRuntimeConfig;
  now?: Date;
}) {
  if (!Number.isInteger(strength) || strength < 0 || strength > IMAGE_LIMITS.blurStrengthMax) throw new ImageApiError(400, "invalid_strength", "Choose a blur strength from 0 to 40.");
  const settingsHash = createHash("sha256").update(JSON.stringify({ action: "hd-v1", strength })).digest("hex");
  const bodyHash = imageBodyHash({ jobId, strength });
  return transaction(pool, async (client) => {
    const result = await client.query<ImageJobRecord>("SELECT * FROM image_jobs WHERE id = $1 AND owner_key = $2 FOR UPDATE", [jobId, owner.ownerKey]);
    const job = result.rows[0];
    if (!job) throw new ImageApiError(404, "job_not_found", "This image job could not be found.");
    if (job.state !== "ready" || !job.job_expires_at || job.job_expires_at <= now) throw new ImageApiError(409, "image_not_ready", "This image is not ready for an HD download.");
    if (!owner.userId) throw new ImageApiError(401, "sign_in_required", "Sign in to download the original-size image.");
    const entitlement = await premiumEntitlement(client, owner.userId, now);
    if (!entitlement) throw new ImageApiError(403, "premium_required", "Premium access is required for an HD download.");
    if (job.action === "remove-background" && strength !== 0) throw new ImageApiError(400, "invalid_strength", "Background removal does not use a blur strength.");

    const priorOperation = await client.query<{ body_hash: string; resource_id: string }>(
      `SELECT body_hash, resource_id FROM image_operations WHERE owner_key = $1 AND operation = 'render' AND idempotency_key = $2 FOR UPDATE`,
      [owner.ownerKey, idempotencyKey],
    );
    if (priorOperation.rows[0]) {
      if (priorOperation.rows[0].body_hash.trim() !== bodyHash) throw new ImageApiError(409, "idempotency_conflict", "This operation key was already used with different details.");
      const render = await client.query<{ id: string; state: string }>("SELECT id, state FROM image_renders WHERE id = $1", [priorOperation.rows[0].resource_id]);
      if (!render.rows[0]) throw new ImageApiError(409, "render_expired", "This HD request can no longer be reused.");
      return { renderId: render.rows[0].id, state: render.rows[0].state, reused: true };
    }
    const existing = await client.query<{ id: string; state: string }>("SELECT id, state FROM image_renders WHERE job_id = $1 AND settings_hash = $2 FOR UPDATE", [jobId, settingsHash]);
    if (existing.rows[0]) {
      await reserveImageOperation(client, owner.ownerKey, "render", idempotencyKey, bodyHash, existing.rows[0].id);
      return { renderId: existing.rows[0].id, state: existing.rows[0].state, reused: true };
    }
    await client.query("INSERT INTO image_render_usage (job_id) VALUES ($1) ON CONFLICT (job_id) DO NOTHING", [jobId]);
    const usage = await client.query<{ admitted_variants: number }>("SELECT admitted_variants FROM image_render_usage WHERE job_id = $1 FOR UPDATE", [jobId]);
    if ((usage.rows[0]?.admitted_variants ?? IMAGE_LIMITS.maxRendersPerJob) >= IMAGE_LIMITS.maxRendersPerJob) {
      throw new ImageApiError(429, "render_limit_reached", "This image has reached its HD version limit.");
    }
    await assertImageServiceReady(client, config);
    const admission = await client.query<{ pending_count: number }>("SELECT pending_count FROM image_admission_state WHERE singleton = true FOR UPDATE");
    if (!admission.rows[0] || admission.rows[0].pending_count >= IMAGE_LIMITS.maxPendingGlobal) {
      throw new ImageApiError(429, "image_queue_full", "Image processing is busy. Try again shortly.", 30);
    }
    const day = utcDay(now);
    const month = utcMonth(now);
    await reserveBudget(client, "all", day, month, config.renderReservationMicroUsd);
    const renderId = randomUUID();
    await client.query(
      `INSERT INTO image_renders (id, job_id, owner_key, strength, settings_hash, state, budget_reserved_micro_usd, budget_day, budget_month)
       VALUES ($1, $2, $3, $4, $5, 'queued', $6, $7::date, $8::date)`,
      [renderId, jobId, owner.ownerKey, strength, settingsHash, config.renderReservationMicroUsd, day, month],
    );
    await client.query("UPDATE image_render_usage SET admitted_variants = admitted_variants + 1, updated_at = now() WHERE job_id = $1", [jobId]);
    await client.query("UPDATE image_admission_state SET pending_count = pending_count + 1, updated_at = now() WHERE singleton = true");
    await reserveImageOperation(client, owner.ownerKey, "render", idempotencyKey, bodyHash, renderId);
    return { renderId, state: "queued" as const, reused: false };
  });
}

export async function signImageDownload({
  owner,
  jobId,
  kind,
  renderId,
  pool = getDatabasePool(),
  storage = createImageStorage(),
  config = getImageRuntimeConfig(),
  now = new Date(),
}: {
  owner: ImageOwner;
  jobId: string;
  kind: "preview" | "hd";
  renderId?: string;
  pool?: Pool;
  storage?: ImageStorage;
  config?: ImageRuntimeConfig;
  now?: Date;
}) {
  const signing = await transaction(pool, async (client) => {
    const result = await client.query<ImageJobRecord>("SELECT * FROM image_jobs WHERE id = $1 AND owner_key = $2 FOR UPDATE", [jobId, owner.ownerKey]);
    const job = result.rows[0];
    if (!job) throw new ImageApiError(404, "job_not_found", "This image job could not be found.");
    if (job.state !== "ready" || !job.job_expires_at || job.job_expires_at <= now) throw new ImageApiError(410, "job_expired", "This image is not available. Upload it again to continue.");
    const access = owner.userId ? await premiumEntitlement(client, owner.userId, now) : null;
    let keys: Array<{ key: string; role: "download" | "source" | "mask"; bytes: number }>;
    if (kind === "preview" && job.client_preview) {
      if (!owner.userId || !access) throw new ImageApiError(owner.userId ? 403 : 401, "premium_required", "Premium access is required to open this image.");
      if (!job.canonical_key || !job.full_mask_key) throw new ImageApiError(404, "preview_not_found", "This image is not available.");
      const artifacts = await client.query<{ object_key: string; bytes: number }>(
        "SELECT object_key, bytes FROM image_artifacts WHERE job_id = $1 AND object_key = ANY($2::text[]) AND deleted_at IS NULL",
        [jobId, [job.canonical_key, job.full_mask_key]],
      );
      const byKey = new Map(artifacts.rows.map((row) => [row.object_key, Number(row.bytes)]));
      if (!byKey.has(job.canonical_key) || !byKey.has(job.full_mask_key)) throw new ImageApiError(404, "preview_not_found", "This image is not available.");
      keys = [
        { key: job.canonical_key, role: "source", bytes: byKey.get(job.canonical_key)! },
        { key: job.full_mask_key, role: "mask", bytes: byKey.get(job.full_mask_key)! },
      ];
    } else if (kind === "preview") {
      if (!job.preview_key) throw new ImageApiError(404, "preview_not_found", "This image preview is not available.");
      const artifacts = await client.query<{ object_key: string; bytes: number }>(
        `SELECT object_key, bytes FROM image_artifacts
          WHERE job_id = $1 AND object_key = ANY($2::text[]) AND deleted_at IS NULL`,
        [jobId, [job.preview_key, ...(job.action === "blur-background" ? [job.preview_source_key, job.preview_mask_key].filter(Boolean) : [])]],
      );
      const byKey = new Map(artifacts.rows.map((row) => [row.object_key, Number(row.bytes)]));
      keys = [{ key: job.preview_key, role: "download", bytes: byKey.get(job.preview_key) ?? Number(job.preview_bytes ?? 0) }];
      if (job.action === "blur-background" && job.preview_source_key && job.preview_mask_key) {
        keys.push({ key: job.preview_source_key, role: "source", bytes: byKey.get(job.preview_source_key) ?? 0 });
        keys.push({ key: job.preview_mask_key, role: "mask", bytes: byKey.get(job.preview_mask_key) ?? 0 });
      }
    } else {
      if (!owner.userId || !access) throw new ImageApiError(owner.userId ? 403 : 401, owner.userId ? "premium_required" : "sign_in_required", owner.userId ? "Premium access is required for an HD download." : "Sign in to download the original-size image.");
      if (!renderId) throw new ImageApiError(400, "render_required", "Request an HD output before downloading it.");
      const renderResult = await client.query<{ state: string; output_key: string | null; output_bytes: number | null }>(
        "SELECT state, output_key, output_bytes FROM image_renders WHERE id = $1 AND job_id = $2 AND owner_key = $3 FOR UPDATE",
        [renderId, jobId, owner.ownerKey],
      );
      const render = renderResult.rows[0];
      if (!render) throw new ImageApiError(404, "render_not_found", "This image output could not be found.");
      if (render.state !== "ready" || !render.output_key) throw new ImageApiError(409, "render_not_ready", "Your HD image is still processing.", 3);
      keys = [{ key: render.output_key, role: "download", bytes: Number(render.output_bytes ?? 0) }];
    }
    await touchRateCounter(client, owner.ownerKey, "download_minute", "", IMAGE_LIMITS.maxSignedDownloadsPerMinute, 60_000, now);
    await touchRateCounter(client, owner.ownerKey, "download_job_day", jobId, IMAGE_LIMITS.maxSignedDownloadsPerJobPerDay, 24 * 60 * 60_000, now);
    const egressBytes = keys.reduce((sum, item) => sum + item.bytes, 0);
    const amount = Math.max(1, estimateVariableCostMicroUsd({ cpuSeconds: 0, storageBytes: 0, egressBytes, config }));
    const day = utcDay(now);
    const month = utcMonth(now);
    await spendBudgetNow(client, "all", day, month, amount);
    if (!access) await spendBudgetNow(client, "free", day, month, amount);
    return { job, keys, expiresAt: new Date(now.getTime() + IMAGE_LIMITS.signedUrlSeconds * 1_000).toISOString() };
  });

  const signed = await Promise.all(signing.keys.map(async (item) => ({
    role: item.role,
    url: await storage.signDownload(item.key, "image/png", item.role === "mask" ? "subject-mask.png" : item.role === "source" ? "image-preview-source.png" : signing.job.action === "blur-background" ? "blurred-background.png" : "background-removed.png"),
  })));
  const byRole = Object.fromEntries(signed.map((item) => [item.role, item.url]));
  return {
    downloadUrl: byRole.download ?? null,
    clientPreview: kind === "preview" && signing.job.client_preview,
    ...(byRole.source ? { sourceUrl: byRole.source } : {}),
    ...(byRole.mask ? { maskUrl: byRole.mask } : {}),
    dimensions: kind === "preview" ? { width: signing.job.preview_width, height: signing.job.preview_height } : { width: signing.job.source_width, height: signing.job.source_height },
    expiresAt: signing.expiresAt,
  };
}

export async function claimNextImageWork({ pool = getDatabasePool(), now = new Date() }: { pool?: Pool; now?: Date } = {}) {
  return transaction(pool, async (client) => {
    const jobResult = await client.query<{ id: string; created_at: Date }>(
      `SELECT id, created_at FROM image_jobs WHERE state = 'queued' AND due_at <= $1
        ORDER BY due_at, created_at, id FOR UPDATE SKIP LOCKED LIMIT 1`,
      [now],
    );
    const renderResult = await client.query<{ id: string; created_at: Date }>(
      `SELECT id, created_at FROM image_renders WHERE state = 'queued' AND created_at <= $1
        ORDER BY created_at, id FOR UPDATE SKIP LOCKED LIMIT 1`,
      [now],
    );
    const job = jobResult.rows[0];
    const render = renderResult.rows[0];
    if (!job && !render) return null;
    const useJob = Boolean(job && (!render || job.created_at <= render.created_at));
    const id = useJob ? job!.id : render!.id;
    const leaseToken = randomUUID();
    const table = useJob ? "image_jobs" : "image_renders";
    const claimed = await client.query(
      `UPDATE ${table} SET state = 'processing', attempts = attempts + 1, lease_token = $2,
              lease_until = $3::timestamptz + ($4::int * interval '1 millisecond'), updated_at = now()
        WHERE id = $1 AND state = 'queued' RETURNING id, attempts`,
      [id, leaseToken, now, IMAGE_LIMITS.leaseMs],
    );
    if (!claimed.rows[0]) return null;
    return { kind: useJob ? "job" as const : "render" as const, id, leaseToken, attempts: claimed.rows[0].attempts };
  });
}

export async function failImageLease({
  kind,
  id,
  leaseToken,
  safeCode,
  actualMicroUsd,
  pool = getDatabasePool(),
  now = new Date(),
}: {
  kind: "job" | "render";
  id: string;
  leaseToken: string;
  safeCode: string;
  actualMicroUsd?: number;
  pool?: Pool;
  now?: Date;
}) {
  if (!/^[a-z0-9_]{1,80}$/.test(safeCode)) throw new Error("invalid_safe_error_code");
  return transaction(pool, async (client) => {
    if (kind === "job") {
      const result = await client.query<ImageJobRecord>("SELECT * FROM image_jobs WHERE id = $1 AND lease_token = $2 AND state = 'processing' FOR UPDATE", [id, leaseToken]);
      const job = result.rows[0];
      if (!job) return false;
      await client.query("UPDATE image_jobs SET state = 'failed', lease_token = NULL, lease_until = NULL, safe_error_code = $3, terminal_at = $4, updated_at = now() WHERE id = $1 AND lease_token = $2", [id, leaseToken, safeCode, now]);
      await client.query("UPDATE image_admission_state SET pending_count = GREATEST(0, pending_count - 1), updated_at = now() WHERE singleton = true");
      const actual = actualMicroUsd === undefined ? Number(job.financial_reservation_micro_usd) : actualMicroUsd + Number(job.financial_actual_micro_usd);
      await releaseJobAllowance(client, id, false);
      await settleJobFinancials(client, job, actual);
      await enqueueJobObjectsForDeletion(client, id, now);
      return true;
    }
    const renderResult = await client.query<{ job_id: string; budget_reserved_micro_usd: number; budget_day: Date; budget_month: Date; state: string }>(
      "SELECT job_id, budget_reserved_micro_usd, budget_day, budget_month, state FROM image_renders WHERE id = $1 AND lease_token = $2 AND state = 'processing' FOR UPDATE",
      [id, leaseToken],
    );
    const render = renderResult.rows[0];
    if (!render) return false;
    await client.query("UPDATE image_renders SET state = 'failed', lease_token = NULL, lease_until = NULL, safe_error_code = $3, updated_at = now() WHERE id = $1 AND lease_token = $2", [id, leaseToken, safeCode]);
    await client.query("UPDATE image_admission_state SET pending_count = GREATEST(0, pending_count - 1), updated_at = now() WHERE singleton = true");
    const reservation = Number(render.budget_reserved_micro_usd);
    const actual = actualMicroUsd === undefined ? reservation : actualMicroUsd;
    const actualSettled = Math.min(reservation, Math.max(0, actual));
    const breached = actual > reservation;
    for (const [period, start] of [["day", utcDay(render.budget_day)], ["month", utcMonth(render.budget_month)]] as const) {
      await client.query(
        `UPDATE image_budget_periods SET reserved_micro_usd = GREATEST(0, reserved_micro_usd - $3), spent_micro_usd = spent_micro_usd + $4, updated_at = now()
          WHERE scope = 'all' AND period_kind = $1 AND period_start = $2::date`,
        [period, start, reservation, actualSettled],
      );
    }
    if (breached) {
      await client.query("UPDATE image_admission_state SET cost_breach = true, updated_at = now() WHERE singleton = true");
      await client.query("UPDATE service_health SET image_circuit_open = true, updated_at = now() WHERE singleton = true");
    }
    await client.query(
      `INSERT INTO image_delete_queue (object_key, job_id, due_at)
       SELECT object_key, job_id, $3 FROM image_artifacts
        WHERE job_id = $1 AND object_key = $2 AND deleted_at IS NULL
       ON CONFLICT (object_key) DO NOTHING`,
      [render.job_id, `image-jobs/${render.job_id}/render-${id}-${leaseToken}.png`, now],
    );
    return true;
  });
}

export async function expireStaleImageLeases({ pool = getDatabasePool(), now = new Date(), limit = 10 }: { pool?: Pool; now?: Date; limit?: number } = {}) {
  const jobs = await pool.query<{ id: string; lease_token: string }>(
    `SELECT id, lease_token FROM image_jobs
      WHERE state = 'processing' AND lease_until <= $1
      ORDER BY lease_until, id LIMIT $2`,
    [now, Math.min(10, Math.max(0, limit))],
  );
  const renders = await pool.query<{ id: string; lease_token: string }>(
    `SELECT id, lease_token FROM image_renders
      WHERE state = 'processing' AND lease_until <= $1
      ORDER BY lease_until, id LIMIT $2`,
    [now, Math.max(0, Math.min(10 - jobs.rows.length, limit))],
  );
  let failed = 0;
  for (const row of jobs.rows) {
    if (await failImageLease({ kind: "job", id: row.id, leaseToken: row.lease_token, safeCode: "stale_worker_lease", pool, now })) failed += 1;
  }
  for (const row of renders.rows) {
    if (await failImageLease({ kind: "render", id: row.id, leaseToken: row.lease_token, safeCode: "stale_worker_lease", pool, now })) failed += 1;
  }
  return { failed };
}

export function calculateBlurRadius(strength: number, width: number, height: number): number {
  return blurRadiusForStrength(strength, width, height);
}
