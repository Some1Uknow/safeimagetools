// Existing rows are the schedule. An empty system has no periodic queue deadline.
// Gates retain existing cleanup/reconciliation pacing after failed or bounded batches.
export async function nextMaintenanceDelay(pool, {
  billingEnabled = true, sponsorshipEnabled = false, sponsorInFlight = false,
  cleanupNotBefore = 0, reconciliationNotBefore = 0,
} = {}) {
  const { rows: [row] } = await pool.query(`
    WITH cleanup AS (
      SELECT min(due) AS due FROM (
        SELECT awaiting_upload_expires_at AS due FROM image_jobs WHERE state = 'awaiting_upload'
        UNION ALL SELECT due_at + interval '10 minutes' FROM image_jobs WHERE state = 'queued'
        UNION ALL SELECT job_expires_at FROM image_jobs WHERE state = 'ready'
        UNION ALL SELECT CASE WHEN q.lease_token IS NULL THEN q.due_at ELSE q.lease_until END
          FROM image_delete_queue q JOIN image_artifacts a USING (object_key) WHERE a.deleted_at IS NULL
        UNION ALL SELECT expires_at FROM checkout_attempts WHERE status = 'pending'
        UNION ALL SELECT completed_at + interval '30 days' FROM billing_events WHERE state = 'done'
        UNION ALL SELECT expires_at FROM billing_webhook_dedupes
        UNION ALL SELECT updated_at + interval '30 days' FROM checkout_attempts
          WHERE status IN ('confirmed','failed','expired') AND plan NOT IN ('starter','max')
        UNION ALL SELECT j.terminal_at + interval '7 days' FROM image_jobs j
          WHERE j.state IN ('failed','expired') AND j.retained_released_at IS NOT NULL
          AND NOT EXISTS (SELECT 1 FROM image_artifacts a WHERE a.job_id = j.id AND a.deleted_at IS NULL)
          AND NOT EXISTS (SELECT 1 FROM image_delete_queue q WHERE q.job_id = j.id)
        UNION ALL SELECT created_at + interval '7 days' FROM image_operations
        UNION ALL SELECT updated_at + interval '48 hours' FROM image_rate_counters
        UNION ALL SELECT updated_at + interval '48 hours' FROM image_owner_limits
      ) rows
    ), sponsor_due AS (
      SELECT min(due) AS due FROM (
        SELECT due_at AS due FROM sponsor_events WHERE state <> 'done' AND attempts < 8
        UNION ALL SELECT last_verified_at + interval '1 hour' FROM sponsor_campaigns WHERE subscription_id IS NOT NULL AND last_verified_at IS NOT NULL
        UNION ALL SELECT clock_timestamp() FROM sponsor_campaigns WHERE subscription_id IS NOT NULL AND last_verified_at IS NULL
        UNION ALL SELECT clock_timestamp() FROM sponsor_campaigns
          WHERE billing_status = 'active' AND paid_until > now()
          AND (review = 'pending' OR findings ? 'rescreenState' OR screened_at IS NULL)
        UNION ALL SELECT screened_at + interval '23 hours' FROM sponsor_campaigns
          WHERE review = 'approved' AND billing_status = 'active' AND paid_until > now()
        UNION ALL SELECT a.created_at + interval '25 hours' FROM sponsor_checkouts a
          JOIN sponsor_slots s ON s.attempt_id = a.id WHERE a.state IN ('pending','creating','unknown')
        UNION ALL SELECT expires_at FROM sponsor_permits
        UNION ALL SELECT next_run_at FROM sponsor_jobs WHERE name IN ('traffic','http-traffic')
      ) rows
    )
    SELECT ceil(extract(epoch FROM (min(due) - clock_timestamp())) * 1000) AS next_delay_ms
    FROM (
      SELECT due_at AS due FROM billing_events WHERE $1 AND state = 'pending'
      UNION ALL SELECT lease_until FROM billing_events WHERE $1 AND state = 'processing'
      UNION ALL SELECT lease_until FROM image_jobs WHERE state = 'processing'
      UNION ALL SELECT lease_until FROM image_renders WHERE state = 'processing'
      UNION ALL SELECT due_at FROM image_jobs WHERE state = 'queued' AND due_at > clock_timestamp()
      UNION ALL SELECT created_at FROM image_renders WHERE state = 'queued' AND created_at > clock_timestamp()
      UNION ALL SELECT greatest(due, to_timestamp($3::double precision / 1000)) FROM cleanup WHERE due IS NOT NULL
      UNION ALL SELECT greatest(last_verified_at + interval '24 hours', to_timestamp($4::double precision / 1000))
        FROM billing_subscriptions WHERE $1
      UNION ALL SELECT greatest(due, coalesce((SELECT next_run_at FROM sponsor_jobs WHERE name = 'maintenance'), clock_timestamp()))
        FROM sponsor_due WHERE $2 AND NOT $5 AND due IS NOT NULL
    ) deadlines`, [billingEnabled, sponsorshipEnabled, cleanupNotBefore, reconciliationNotBefore, sponsorInFlight]);
  return row?.next_delay_ms === null || row?.next_delay_ms === undefined ? null : Math.min(2_147_483_647, Math.max(1_000, Number(row.next_delay_ms)));
}
