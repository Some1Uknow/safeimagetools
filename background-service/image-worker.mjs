import { createHash } from "node:crypto";
import { getImageRuntimeConfig, IMAGE_LIMITS, estimateVariableCostMicroUsd } from "../api/_lib/image-config.ts";
import { ImageProcessingError } from "./image-processor.mjs";

function utcDay(value) {
  return new Date(value).toISOString().slice(0, 10);
}

function utcMonth(value) {
  return `${new Date(value).toISOString().slice(0, 7)}-01`;
}

async function transaction(pool, work) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL statement_timeout = '5s'");
    const value = await work(client);
    await client.query("COMMIT");
    return value;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

function safeErrorCode(error) {
  if (error instanceof ImageProcessingError) return error.code;
  if (error && typeof error === "object" && "code" in error && typeof error.code === "string" && /^[a-z0-9_]{1,80}$/.test(error.code)) return error.code;
  if (error instanceof Error && /^[a-z0-9_]{1,80}$/.test(error.message)) return error.message;
  return "image_processing_failed";
}

async function registerArtifacts(pool, { jobId, leaseToken, artifacts, expiresAt, now = new Date() }) {
  return transaction(pool, async (client) => {
    const current = await client.query("SELECT artifact_bytes FROM image_jobs WHERE id = $1 AND state = 'processing' AND lease_token = $2 FOR UPDATE", [jobId, leaseToken]);
    if (!current.rows[0]) throw new Error("image_lease_lost");
    const currentTotal = await client.query("SELECT COALESCE(sum(bytes), 0) AS total FROM image_artifacts WHERE job_id = $1 AND deleted_at IS NULL", [jobId]);
    const added = artifacts.reduce((sum, artifact) => sum + artifact.bytes.byteLength, 0);
    if (Number(currentTotal.rows[0]?.total ?? 0) + added > IMAGE_LIMITS.maxArtifactsPerJobBytes) throw new ImageProcessingError("artifact_limit_exceeded");
    for (const artifact of artifacts) {
      await client.query(
        `INSERT INTO image_artifacts (object_key, job_id, kind, bytes, delete_after)
         VALUES ($1, $2, $3, $4, $5) ON CONFLICT (object_key) DO UPDATE SET bytes = EXCLUDED.bytes, delete_after = EXCLUDED.delete_after`,
        [artifact.key, jobId, artifact.kind, artifact.bytes.byteLength, artifact.deleteAfter ?? expiresAt],
      );
    }
    await client.query("UPDATE image_jobs SET artifact_bytes = $2, updated_at = now() WHERE id = $1 AND lease_token = $3", [jobId, Number(currentTotal.rows[0]?.total ?? 0) + added, leaseToken]);
    return now;
  });
}

async function enqueueArtifacts(client, jobId, now) {
  await client.query(
    `INSERT INTO image_delete_queue (object_key, job_id, due_at)
     SELECT object_key, job_id, CASE WHEN kind = 'upload' THEN GREATEST(delete_after, $2) ELSE $2 END
       FROM image_artifacts WHERE job_id = $1 AND deleted_at IS NULL
     ON CONFLICT (object_key) DO UPDATE SET due_at = LEAST(image_delete_queue.due_at, EXCLUDED.due_at)`,
    [jobId, now],
  );
}

async function settleBudget(client, { scope, day, month, reservation, actual }) {
  const settled = Math.min(reservation, Math.max(0, actual));
  const breached = actual > reservation;
  for (const [period, start] of [["day", utcDay(day)], ["month", utcMonth(month)]]) {
    await client.query(
      `UPDATE image_budget_periods
          SET reserved_micro_usd = GREATEST(0, reserved_micro_usd - $3),
              spent_micro_usd = spent_micro_usd + $4,
              updated_at = now()
        WHERE scope = $1 AND period_kind = $2 AND period_start = $5::date`,
      [scope, period, reservation, settled, start],
    );
  }
  if (breached) {
    await client.query("UPDATE image_admission_state SET cost_breach = true, updated_at = now() WHERE singleton = true");
    await client.query("UPDATE service_health SET image_circuit_open = true, updated_at = now() WHERE singleton = true");
  }
  return breached;
}

async function failJob(pool, storage, job, leaseToken, safeCode, actualMicroUsd, now = new Date()) {
  const finalized = await transaction(pool, async (client) => {
    const result = await client.query("SELECT * FROM image_jobs WHERE id = $1 AND lease_token = $2 AND state = 'processing' FOR UPDATE", [job.id, leaseToken]);
    const current = result.rows[0];
    if (!current) return false;
    await client.query(
      `UPDATE image_jobs SET state = 'failed', lease_token = NULL, lease_until = NULL,
              safe_error_code = $3, terminal_at = $4, financial_actual_micro_usd = $5, updated_at = now()
        WHERE id = $1 AND lease_token = $2`,
      [job.id, leaseToken, safeCode, now, Math.min(Number(current.financial_reservation_micro_usd), actualMicroUsd)],
    );
    await client.query("UPDATE image_admission_state SET pending_count = GREATEST(0, pending_count - 1), updated_at = now() WHERE singleton = true");
    const usage = await client.query("SELECT user_id, period_index, state FROM usage_reservations WHERE job_id = $1 FOR UPDATE", [job.id]);
    const reservation = usage.rows[0];
    if (reservation?.state === "reserved") {
      if (reservation.user_id && reservation.period_index !== null) {
        await client.query("UPDATE entitlement_periods SET reserved = GREATEST(0, reserved - 1), updated_at = now() WHERE user_id = $1 AND period_index = $2", [reservation.user_id, reservation.period_index]);
      }
      await client.query("UPDATE usage_reservations SET state = 'released', settled_micro_usd = $2, settled_at = now() WHERE job_id = $1", [job.id, Math.min(Number(current.financial_reservation_micro_usd), actualMicroUsd)]);
    }
    const totalCost = Math.max(Number(current.financial_actual_micro_usd), actualMicroUsd);
    const reservationMicro = Number(current.financial_reservation_micro_usd);
    const breached = await settleBudget(client, { scope: "all", day: current.budget_day, month: current.budget_month, reservation: reservationMicro, actual: totalCost });
    if (current.free_budget) await settleBudget(client, { scope: "free", day: current.budget_day, month: current.budget_month, reservation: reservationMicro, actual: totalCost });
    await enqueueArtifacts(client, job.id, now);
    return !breached;
  });
  void storage;
  return finalized;
}

async function loadJob(pool, id, leaseToken) {
  const result = await pool.query("SELECT * FROM image_jobs WHERE id = $1 AND state = 'processing' AND lease_token = $2", [id, leaseToken]);
  return result.rows[0] ?? null;
}

async function finishJob(pool, job, leaseToken, processed, artifacts, inputEgressBytes, now = new Date()) {
  const config = getImageRuntimeConfig();
  const storageBytes = artifacts.reduce((sum, artifact) => sum + artifact.bytes.byteLength, 0) + processed.inputBytes;
  const actualMicroUsd = estimateVariableCostMicroUsd({ cpuSeconds: processed.cpuSeconds, storageBytes, egressBytes: inputEgressBytes, config });
  if (actualMicroUsd > Number(job.financial_reservation_micro_usd)) {
    await failJob(pool, null, job, leaseToken, "cost_reservation_exceeded", actualMicroUsd, now);
    return { ready: false, errorCode: "cost_reservation_exceeded" };
  }
  const expiresAt = new Date(now.getTime() + IMAGE_LIMITS.readyRetentionMs);
  const artifactRefs = artifacts.map((artifact) => ({ key: artifact.key, kind: artifact.kind, bytes: artifact.bytes }));
  await registerArtifacts(pool, { jobId: job.id, leaseToken, artifacts: artifactRefs, expiresAt, now });
  for (const artifact of artifacts) await artifact.storage.put(artifact.key, artifact.bytes, "image/png");

  return transaction(pool, async (client) => {
    const current = await client.query("SELECT * FROM image_jobs WHERE id = $1 AND state = 'processing' AND lease_token = $2 FOR UPDATE", [job.id, leaseToken]);
    const row = current.rows[0];
    if (!row) throw new Error("image_lease_lost");
    const refs = Object.fromEntries(artifacts.map((artifact) => [artifact.kind, artifact.key]));
    await client.query(
      `UPDATE image_jobs SET state = 'ready', lease_token = NULL, lease_until = NULL,
              canonical_key = $3, canonical_sha256 = $4, canonical_bytes = $5,
              source_width = $6, source_height = $7,
              preview_source_key = $8, preview_key = $9, preview_mask_key = $10, full_mask_key = $11,
              preview_width = $12, preview_height = $13, preview_bytes = $14,
              job_expires_at = $15, ready_at = $16, terminal_at = $16,
              financial_actual_micro_usd = $17, client_preview = $18, updated_at = now()
        WHERE id = $1 AND lease_token = $2`,
      [job.id, leaseToken, refs.canonical, processed.canonicalSha256, processed.canonical.byteLength,
        processed.width, processed.height, refs.preview_source, refs.preview, refs.preview_mask, refs.full_mask,
        processed.previewWidth, processed.previewHeight, (processed.previewOutput?.byteLength ?? 0), expiresAt, now, actualMicroUsd, !job.free_budget],
    );
    await client.query("UPDATE image_admission_state SET pending_count = GREATEST(0, pending_count - 1), updated_at = now() WHERE singleton = true");
    const usage = await client.query("SELECT user_id, period_index, state FROM usage_reservations WHERE job_id = $1 FOR UPDATE", [job.id]);
    const reservation = usage.rows[0];
    if (reservation?.state === "reserved") {
      if (reservation.user_id && reservation.period_index !== null) {
        await client.query("UPDATE entitlement_periods SET reserved = GREATEST(0, reserved - 1), consumed = consumed + 1, updated_at = now() WHERE user_id = $1 AND period_index = $2", [reservation.user_id, reservation.period_index]);
      }
      await client.query("UPDATE usage_reservations SET state = 'consumed', settled_micro_usd = $2, settled_at = now() WHERE job_id = $1", [job.id, actualMicroUsd]);
    }
    await settleBudget(client, { scope: "all", day: row.budget_day, month: row.budget_month, reservation: Number(row.financial_reservation_micro_usd), actual: actualMicroUsd });
    if (row.free_budget) await settleBudget(client, { scope: "free", day: row.budget_day, month: row.budget_month, reservation: Number(row.financial_reservation_micro_usd), actual: actualMicroUsd });
    await client.query(
      `INSERT INTO image_delete_queue (object_key, job_id, due_at)
       VALUES ($1, $2, $3) ON CONFLICT (object_key) DO NOTHING`,
      [job.upload_key, job.id, job.upload_expires_at],
    );
    return { ready: true, previewBytes: (processed.previewOutput?.byteLength ?? 0) };
  });
}

async function processJob({ pool, storage, processor, id, leaseToken }) {
  const job = await loadJob(pool, id, leaseToken);
  if (!job) return { ok: false, ignored: true };
  const startedAt = process.hrtime.bigint();
  let input = Buffer.alloc(0);
  try {
    const info = await storage.head(job.upload_key);
    if (!info || !info.contentType || info.bytes < 1) throw new ImageProcessingError("upload_missing");
    if (info.bytes > IMAGE_LIMITS.uploadBytes) throw new ImageProcessingError("image_too_large");
    input = await storage.get(job.upload_key, IMAGE_LIMITS.uploadBytes);
    const processed = await processor.process(input, info.contentType, job.action, { storePreview: job.free_budget });
    const canonicalSha256 = createHash("sha256").update(processed.canonical).digest("hex");
    const keyPrefix = `image-jobs/${job.id}/attempt-${job.attempts}-${leaseToken}`;
    const artifacts = [
      { key: `${keyPrefix}/canonical.png`, kind: "canonical", bytes: processed.canonical, storage },
      { key: `${keyPrefix}/full-mask.png`, kind: "full_mask", bytes: processed.fullMask, storage },
      ...(job.free_budget ? [
        { key: `${keyPrefix}/preview-source.png`, kind: "preview_source", bytes: processed.previewSource, storage },
        { key: `${keyPrefix}/preview-mask.png`, kind: "preview_mask", bytes: processed.previewMask, storage },
        { key: `${keyPrefix}/preview.png`, kind: "preview", bytes: processed.previewOutput, storage },
      ] : []),
    ];
    processed.canonicalSha256 = canonicalSha256;
    const result = await finishJob(pool, job, leaseToken, processed, artifacts, input.byteLength, new Date());
    return result.ready === false ? { ok: false, ...result } : { ok: true, ...result };
  } catch (error) {
    const code = safeErrorCode(error);
    const cpuSeconds = Number(process.hrtime.bigint() - startedAt) / 1e9;
    const config = getImageRuntimeConfig();
    const actual = estimateVariableCostMicroUsd({ cpuSeconds, storageBytes: input.byteLength, egressBytes: input.byteLength, config });
    await failJob(pool, storage, job, leaseToken, code, code === "image_storage_unavailable" ? Number(job.financial_reservation_micro_usd) : actual, new Date()).catch(() => false);
    return { ok: false, errorCode: code };
  }
}

async function finishRender(pool, storage, processor, renderId, leaseToken, now = new Date()) {
  const result = await pool.query(
    `SELECT r.*, j.action, j.canonical_key, j.full_mask_key, j.source_width, j.source_height,
            j.job_expires_at, j.artifact_bytes, j.owner_key, j.user_id, j.state AS job_state
       FROM image_renders r JOIN image_jobs j ON j.id = r.job_id
      WHERE r.id = $1 AND r.state = 'processing' AND r.lease_token = $2`,
    [renderId, leaseToken],
  );
  const row = result.rows[0];
  if (!row) return { ok: false, ignored: true };
  if (row.job_state !== "ready" || !row.job_expires_at || new Date(row.job_expires_at) <= now) {
    throw new ImageProcessingError("job_expired");
  }
  const access = await pool.query(
    `SELECT provider_status, last_confirmed_paid_through, access_block_reason, last_verified_at
       FROM billing_subscriptions WHERE user_id = $1 ORDER BY updated_at DESC LIMIT 1`,
    [row.user_id],
  );
  const currentAccess = access.rows[0];
  if (!currentAccess || !currentAccess.last_confirmed_paid_through || new Date(currentAccess.last_confirmed_paid_through) <= now || currentAccess.access_block_reason || !["active", "cancelled", "past_due", "on_hold", "paused"].includes(currentAccess.provider_status) || new Date(currentAccess.last_verified_at).getTime() < now.getTime() - 24 * 60 * 60_000) {
    throw new ImageProcessingError("premium_required");
  }
  const startedAt = process.hrtime.bigint();
  const [canonical, fullMask] = await Promise.all([
    storage.get(row.canonical_key, IMAGE_LIMITS.maxArtifactsPerJobBytes),
    storage.get(row.full_mask_key, IMAGE_LIMITS.maxArtifactsPerJobBytes),
  ]);
  const rendered = await processor.render(canonical, fullMask, row.source_width, row.source_height, row.action, row.strength);
  const cpuSeconds = Number(process.hrtime.bigint() - startedAt) / 1e9;
  const config = getImageRuntimeConfig();
  const actualMicroUsd = estimateVariableCostMicroUsd({ cpuSeconds, storageBytes: rendered.output.byteLength, egressBytes: canonical.byteLength + fullMask.byteLength, config });
  if (actualMicroUsd > Number(row.budget_reserved_micro_usd)) throw new ImageProcessingError("cost_reservation_exceeded");
  if (Number(row.artifact_bytes) + rendered.output.byteLength > IMAGE_LIMITS.maxArtifactsPerJobBytes) throw new ImageProcessingError("artifact_limit_exceeded");
  const outputKey = `image-jobs/${row.job_id}/render-${renderId}-${leaseToken}.png`;
  await transaction(pool, async (client) => {
    const locked = await client.query(
      `SELECT j.artifact_bytes, j.job_expires_at
         FROM image_jobs j JOIN image_renders r ON r.job_id = j.id
        WHERE j.id = $1 AND r.id = $2 AND r.state = 'processing' AND r.lease_token = $3
        FOR UPDATE OF j, r`,
      [row.job_id, renderId, leaseToken],
    );
    if (!locked.rows[0]) throw new Error("render_lease_lost");
    const total = await client.query("SELECT COALESCE(sum(bytes), 0) AS total FROM image_artifacts WHERE job_id = $1 AND deleted_at IS NULL", [row.job_id]);
    if (Number(total.rows[0]?.total ?? 0) + rendered.output.byteLength > IMAGE_LIMITS.maxArtifactsPerJobBytes) throw new ImageProcessingError("artifact_limit_exceeded");
    await client.query("INSERT INTO image_artifacts (object_key, job_id, kind, bytes, delete_after) VALUES ($1, $2, 'render', $3, $4)", [outputKey, row.job_id, rendered.output.byteLength, row.job_expires_at]);
    await client.query("UPDATE image_jobs SET artifact_bytes = $2, updated_at = now() WHERE id = $1", [row.job_id, Number(total.rows[0]?.total ?? 0) + rendered.output.byteLength]);
  });
  await storage.put(outputKey, rendered.output, "image/png");
  await transaction(pool, async (client) => {
    const locked = await client.query("SELECT * FROM image_renders WHERE id = $1 AND state = 'processing' AND lease_token = $2 FOR UPDATE", [renderId, leaseToken]);
    const current = locked.rows[0];
    if (!current) throw new Error("render_lease_lost");
    await client.query("UPDATE image_renders SET state = 'ready', output_key = $3, output_bytes = $4, lease_token = NULL, lease_until = NULL, updated_at = now() WHERE id = $1 AND lease_token = $2", [renderId, leaseToken, outputKey, rendered.output.byteLength]);
    await client.query("UPDATE image_admission_state SET pending_count = GREATEST(0, pending_count - 1), updated_at = now() WHERE singleton = true");
    for (const [period, start] of [["day", utcDay(row.budget_day)], ["month", utcMonth(row.budget_month)]]) {
      await client.query(`UPDATE image_budget_periods SET reserved_micro_usd = GREATEST(0, reserved_micro_usd - $3), spent_micro_usd = spent_micro_usd + $4, updated_at = now() WHERE scope = 'all' AND period_kind = $1 AND period_start = $2::date`, [period, start, Number(row.budget_reserved_micro_usd), actualMicroUsd]);
    }
  });
  return { ok: true, ready: true };
}

async function processRender({ pool, storage, processor, id, leaseToken }) {
  try {
    return await finishRender(pool, storage, processor, id, leaseToken);
  } catch (error) {
    const code = safeErrorCode(error);
    const actual = ["premium_required", "job_expired"].includes(code) ? 0 : undefined;
    if (code === "cost_reservation_exceeded") {
      await pool.query("UPDATE image_admission_state SET cost_breach = true, updated_at = now() WHERE singleton = true").catch(() => undefined);
      await pool.query("UPDATE service_health SET image_circuit_open = true, updated_at = now() WHERE singleton = true").catch(() => undefined);
    }
    const { failImageLease } = await import("../api/_lib/image-jobs.ts");
    await failImageLease({ kind: "render", id, leaseToken, safeCode: code, actualMicroUsd: actual }).catch(() => false);
    return { ok: false, errorCode: code };
  }
}

export async function processClaimedImageWork({ pool, storage, processor, work }) {
  if (work.kind === "job") return processJob({ pool, storage, processor, id: work.id, leaseToken: work.leaseToken });
  return processRender({ pool, storage, processor, id: work.id, leaseToken: work.leaseToken });
}

export { safeErrorCode as imageWorkerSafeErrorCode };
