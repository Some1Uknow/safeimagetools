import { settleAiCredit } from "../api/_lib/credits.ts";
import { randomUUID } from "node:crypto";
import { estimateVariableCostMicroUsd, getImageRuntimeConfig } from "../api/_lib/image-config.ts";

const DELETE_LEASE_MS = 180_000;
const RETRY_DELAYS_MS = [60_000, 5 * 60_000, 30 * 60_000, 2 * 60 * 60_000];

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

function utcDay(value) {
  return new Date(value).toISOString().slice(0, 10);
}

function utcMonth(value) {
  return `${new Date(value).toISOString().slice(0, 7)}-01`;
}

async function enqueueJobObjects(client, jobId, now) {
  await client.query(
    `INSERT INTO image_delete_queue (object_key, job_id, due_at)
     SELECT object_key, job_id, CASE WHEN kind = 'upload' THEN GREATEST(delete_after, $2) ELSE $2 END
       FROM image_artifacts WHERE job_id = $1 AND deleted_at IS NULL
     ON CONFLICT (object_key) DO UPDATE SET due_at = LEAST(image_delete_queue.due_at, EXCLUDED.due_at)`,
    [jobId, now],
  );
}

async function settleReservation(client, job, actual) {
  const reservation = Number(job.financial_reservation_micro_usd);
  const settled = Math.min(reservation, Math.max(Number(job.financial_actual_micro_usd ?? 0), actual));
  for (const scope of job.free_budget ? ["all", "free"] : ["all"]) {
    for (const [period, start] of [["day", utcDay(job.budget_day)], ["month", utcMonth(job.budget_month)]]) {
      await client.query(
        `UPDATE image_budget_periods
            SET reserved_micro_usd = GREATEST(0, reserved_micro_usd - $3),
                spent_micro_usd = spent_micro_usd + $4, updated_at = now()
          WHERE scope = $1 AND period_kind = $2 AND period_start = $5::date`,
        [scope, period, reservation, settled, start],
      );
    }
  }
  if (actual > reservation) {
    await client.query("UPDATE image_admission_state SET cost_breach = true, updated_at = now() WHERE singleton = true");
    await client.query("UPDATE service_health SET image_circuit_open = true, updated_at = now() WHERE singleton = true");
  }
  await client.query("UPDATE image_jobs SET financial_actual_micro_usd = $2 WHERE id = $1", [job.id, settled]);
}

async function releaseSuccessAllowance(client, jobId) {
  const result = await client.query(
    "SELECT user_id, period_index, state FROM usage_reservations WHERE job_id = $1 FOR UPDATE",
    [jobId],
  );
  const reservation = result.rows[0];
  if (!reservation || reservation.state !== "reserved") return;
  if (reservation.user_id && reservation.period_index !== null) {
    await client.query(
      `UPDATE entitlement_periods SET reserved = GREATEST(0, reserved - 1), updated_at = now()
        WHERE user_id = $1 AND period_index = $2`,
      [reservation.user_id, reservation.period_index],
    );
  }
  await client.query(
    "UPDATE usage_reservations SET state = 'released', settled_micro_usd = 0, settled_at = now() WHERE job_id = $1",
    [jobId],
  );
}

async function settleQueuedRenders(client, jobId, now) {
  const result = await client.query(
    `SELECT id, budget_reserved_micro_usd, budget_day, budget_month
       FROM image_renders WHERE job_id = $1 AND state = 'queued' FOR UPDATE`,
    [jobId],
  );
  for (const render of result.rows) {
    await settleAiCredit(client, render.id, false);
    await client.query(
      "UPDATE image_renders SET state = 'expired', safe_error_code = 'job_expired', updated_at = $2 WHERE id = $1",
      [render.id, now],
    );
    await client.query("UPDATE image_admission_state SET pending_count = GREATEST(0, pending_count - 1), updated_at = now() WHERE singleton = true");
    for (const [period, start] of [["day", utcDay(render.budget_day)], ["month", utcMonth(render.budget_month)]]) {
      await client.query(
        `UPDATE image_budget_periods SET reserved_micro_usd = GREATEST(0, reserved_micro_usd - $3), updated_at = now()
          WHERE scope = 'all' AND period_kind = $1 AND period_start = $2::date`,
        [period, start, Number(render.budget_reserved_micro_usd)],
      );
    }
  }
  return result.rowCount ?? 0;
}

export async function expireImageJobs({ pool, now = new Date(), limit = 10 } = {}) {
  let config;
  try {
    config = getImageRuntimeConfig();
  } catch {
    config = null;
  }
  return transaction(pool, async (client) => {
    const result = await client.query(
      `SELECT * FROM image_jobs
        WHERE (state = 'awaiting_upload' AND awaiting_upload_expires_at <= $1)
           OR (state = 'queued' AND due_at <= $1::timestamptz - interval '10 minutes')
           OR (state = 'ready' AND job_expires_at <= $1)
        ORDER BY COALESCE(job_expires_at, awaiting_upload_expires_at, due_at), id
        FOR UPDATE SKIP LOCKED LIMIT $2`,
      [now, Math.max(0, Math.min(10, limit))],
    );
    let renders = 0;
    for (const job of result.rows) {
      const hadPendingWork = job.state === "awaiting_upload" || job.state === "queued";
      const readyExpired = job.state === "ready";
      await client.query(
        `UPDATE image_jobs SET state = 'expired', lease_token = NULL, lease_until = NULL,
                safe_error_code = $2, terminal_at = $3, updated_at = now() WHERE id = $1`,
        [job.id, readyExpired ? "output_expired" : job.state === "queued" ? "queue_expired" : "upload_window_expired", now],
      );
      if (hadPendingWork) {
        await client.query("UPDATE image_admission_state SET pending_count = GREATEST(0, pending_count - 1), updated_at = now() WHERE singleton = true");
        await releaseSuccessAllowance(client, job.id);
        const artifacts = await client.query(
          "SELECT COALESCE(sum(bytes), 0)::bigint AS total FROM image_artifacts WHERE job_id = $1 AND deleted_at IS NULL",
          [job.id],
        );
        const actual = config
          ? estimateVariableCostMicroUsd({ cpuSeconds: 0, storageBytes: Number(artifacts.rows[0]?.total ?? 0), egressBytes: 0, config })
          : Number(job.financial_reservation_micro_usd);
        await settleReservation(client, job, actual);
      }
      renders += await settleQueuedRenders(client, job.id, now);
      await enqueueJobObjects(client, job.id, now);
    }
    return { jobs: result.rowCount ?? 0, renders };
  });
}

async function claimDueDeletes(pool, now, limit) {
  return transaction(pool, async (client) => {
    await client.query(
      `UPDATE image_delete_queue SET lease_token = NULL, lease_until = NULL
        WHERE lease_until <= $1`,
      [now],
    );
    const due = await client.query(
      `SELECT q.object_key, q.job_id, q.attempts, a.bytes
         FROM image_delete_queue q JOIN image_artifacts a USING (object_key)
        WHERE q.due_at <= $1 AND q.lease_token IS NULL AND a.deleted_at IS NULL
        ORDER BY q.due_at, q.object_key
        FOR UPDATE OF q SKIP LOCKED LIMIT $2`,
      [now, Math.max(0, Math.min(100, limit))],
    );
    const claimed = [];
    for (const row of due.rows) {
      const leaseToken = randomUUID();
      await client.query(
        `UPDATE image_delete_queue SET lease_token = $2,
                lease_until = $3::timestamptz + ($4::int * interval '1 millisecond')
          WHERE object_key = $1`,
        [row.object_key, leaseToken, now, DELETE_LEASE_MS],
      );
      claimed.push({ ...row, leaseToken });
    }
    return claimed;
  });
}

async function finishObjectDelete(pool, row, now) {
  await transaction(pool, async (client) => {
    const claimed = await client.query(
      "SELECT job_id FROM image_delete_queue WHERE object_key = $1 AND lease_token = $2 FOR UPDATE",
      [row.object_key, row.leaseToken],
    );
    if (!claimed.rows[0]) return;
    const artifact = await client.query(
      `UPDATE image_artifacts SET deleted_at = COALESCE(deleted_at, $2)
        WHERE object_key = $1 AND job_id = $3 AND deleted_at IS NULL RETURNING bytes`,
      [row.object_key, now, row.job_id],
    );
    if (artifact.rows[0]) {
      await client.query(
        "UPDATE image_jobs SET artifact_bytes = GREATEST(0, artifact_bytes - $2), updated_at = now() WHERE id = $1",
        [row.job_id, Number(artifact.rows[0].bytes)],
      );
    }
    await client.query("DELETE FROM image_delete_queue WHERE object_key = $1 AND lease_token = $2", [row.object_key, row.leaseToken]);
    const released = await client.query(
      `UPDATE image_jobs j SET retained_released_at = $2, updated_at = now()
        WHERE j.id = $1 AND j.retained_released_at IS NULL AND j.state IN ('failed', 'expired')
          AND NOT EXISTS (SELECT 1 FROM image_artifacts a WHERE a.job_id = j.id AND a.deleted_at IS NULL)
          AND NOT EXISTS (SELECT 1 FROM image_delete_queue q WHERE q.job_id = j.id)
        RETURNING j.id`,
      [row.job_id, now],
    );
    if (released.rowCount) {
      await client.query("UPDATE image_admission_state SET retained_count = GREATEST(0, retained_count - 1), updated_at = now() WHERE singleton = true");
    }
  });
}

async function retryObjectDelete(pool, row, now, error) {
  const code = error instanceof Error && /^[a-z0-9_]{1,80}$/.test(error.message) ? error.message : "image_delete_failed";
  const delay = RETRY_DELAYS_MS[Math.min(row.attempts, RETRY_DELAYS_MS.length - 1)];
  await pool.query(
    `UPDATE image_delete_queue SET attempts = attempts + 1, due_at = $3::timestamptz + ($4::int * interval '1 millisecond'),
            last_error_code = $5, lease_token = NULL, lease_until = NULL
      WHERE object_key = $1 AND lease_token = $2`,
    [row.object_key, row.leaseToken, now, delay, code],
  );
}

export async function processImageDeleteQueue({ pool, storage, now = new Date(), limit = 100 } = {}) {
  const due = await claimDueDeletes(pool, now, limit);
  let deleted = 0;
  let retried = 0;
  for (const row of due) {
    try {
      await storage.delete(row.object_key);
      await finishObjectDelete(pool, row, now);
      deleted += 1;
    } catch (error) {
      await retryObjectDelete(pool, row, now, error);
      retried += 1;
    }
  }
  return { claimed: due.length, deleted, retried };
}

async function archiveAndDeleteJobs(pool, now, limit) {
  return transaction(pool, async (client) => {
    const candidates = await client.query(
      `SELECT j.*, u.state AS usage_state, u.reserved_micro_usd AS usage_reserved_micro_usd,
              u.settled_micro_usd AS usage_settled_micro_usd
         FROM image_jobs j LEFT JOIN usage_reservations u ON u.job_id = j.id
        WHERE j.state IN ('failed', 'expired') AND j.terminal_at <= $1::timestamptz - interval '7 days'
          AND j.retained_released_at IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM image_artifacts a WHERE a.job_id = j.id AND a.deleted_at IS NULL)
          AND NOT EXISTS (SELECT 1 FROM image_delete_queue q WHERE q.job_id = j.id)
        ORDER BY j.terminal_at, j.id FOR UPDATE OF j SKIP LOCKED LIMIT $2`,
      [now, limit],
    );
    for (const job of candidates.rows) {
      await client.query(
        `INSERT INTO image_job_financial_audit (
           job_id, owner_key, user_id, action, outcome, attempts, reservation_micro_usd, actual_micro_usd,
           usage_state, usage_reserved_micro_usd, usage_settled_micro_usd, budget_day, budget_month, created_at, terminal_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
         ON CONFLICT (job_id) DO NOTHING`,
        [job.id, job.owner_key, job.user_id, job.action, job.state, job.attempts,
          job.financial_reservation_micro_usd, job.financial_actual_micro_usd, job.usage_state,
          job.usage_reserved_micro_usd, job.usage_settled_micro_usd, job.budget_day, job.budget_month,
          job.created_at, job.terminal_at],
      );
      await client.query("DELETE FROM image_jobs WHERE id = $1", [job.id]);
    }
    return candidates.rowCount ?? 0;
  });
}

export async function pruneImageRows({ pool, now = new Date(), limit = 100 } = {}) {
  let remaining = Math.max(0, Math.min(100, limit));
  const jobs = await archiveAndDeleteJobs(pool, now, remaining);
  remaining -= jobs;
  if (remaining > 0) {
    const operations = await pool.query(
      `WITH doomed AS (
         SELECT owner_key, operation, idempotency_key FROM image_operations
          WHERE created_at < $1::timestamptz - interval '7 days'
          ORDER BY created_at LIMIT $2
       )
       DELETE FROM image_operations o USING doomed d
        WHERE o.owner_key = d.owner_key AND o.operation = d.operation AND o.idempotency_key = d.idempotency_key`,
      [now, remaining],
    );
    remaining -= operations.rowCount ?? 0;
  }
  if (remaining > 0) {
    const counters = await pool.query(
      `WITH doomed AS (
         SELECT owner_key, scope, scope_key FROM image_rate_counters
          WHERE updated_at < $1::timestamptz - interval '48 hours'
          ORDER BY updated_at LIMIT $2
       )
       DELETE FROM image_rate_counters c USING doomed d
        WHERE c.owner_key = d.owner_key AND c.scope = d.scope AND c.scope_key = d.scope_key`,
      [now, remaining],
    );
    remaining -= counters.rowCount ?? 0;
  }
  if (remaining > 0) {
    await pool.query(
      `WITH doomed AS (
         SELECT owner_key FROM image_owner_limits WHERE updated_at < $1::timestamptz - interval '48 hours'
          ORDER BY updated_at LIMIT $2
       )
       DELETE FROM image_owner_limits o USING doomed d WHERE o.owner_key = d.owner_key`,
      [now, remaining],
    );
  }
  return { jobs, remainingBudget: remaining };
}

export async function runImageMaintenance({ pool, storage, now = new Date(), limit = 100 } = {}) {
  const max = Math.max(0, Math.min(100, limit));
  const expired = await expireImageJobs({ pool, now, limit: Math.min(10, max) });
  const expiryItems = expired.jobs + expired.renders;
  const deletes = await processImageDeleteQueue({ pool, storage, now, limit: Math.max(0, max - expiryItems) });
  const prune = await pruneImageRows({ pool, now, limit: Math.max(0, max - expiryItems - deletes.claimed) });
  return { expired, deletes, prune, processedItems: expiryItems + deletes.claimed + prune.jobs };
}
