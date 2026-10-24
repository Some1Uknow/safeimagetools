import { randomUUID } from "node:crypto";
import { PermanentBillingEventError, reconcileBillingEvent } from "../api/_lib/billing-events.ts";

const RETRY_DELAYS_MS = [15_000, 60_000, 5 * 60_000, 30 * 60_000, 2 * 60 * 60_000];
const LEASE_MS = 30_000;
const MAX_EVENTS_PER_TICK = 10;
const MAX_STARTED_WORK_MS = 10_000;
export const BILLING_RECONCILIATION_LOCK_KEY = [0x494c4956, 0x5052454d];

async function transaction(pool, work) {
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

async function claimDueEvents(pool, now, limit = MAX_EVENTS_PER_TICK) {
  return transaction(pool, async (client) => {
    await client.query(
      `UPDATE billing_events
          SET state = 'pending', lease_token = NULL, lease_until = NULL, due_at = LEAST(due_at, $1)
        WHERE state = 'processing' AND lease_until <= $1`,
      [now],
    );
    const due = await client.query(
      `SELECT webhook_id, event_type, provider_event_at, resource_type, resource_id, subscription_id, attempts
         FROM billing_events
        WHERE state = 'pending' AND due_at <= $1
        ORDER BY due_at, received_at
        FOR UPDATE SKIP LOCKED
        LIMIT $2`,
      [now, Math.min(MAX_EVENTS_PER_TICK, limit)],
    );
    const claimed = [];
    for (const event of due.rows) {
      const leaseToken = randomUUID();
      const updated = await client.query(
        `UPDATE billing_events
            SET state = 'processing', attempts = attempts + 1,
                lease_token = $2, lease_until = $3::timestamptz + ($4::int * interval '1 millisecond')
          WHERE webhook_id = $1
          RETURNING attempts`,
        [event.webhook_id, leaseToken, now, LEASE_MS],
      );
      claimed.push({ ...event, attempts: updated.rows[0].attempts, leaseToken });
    }
    return claimed;
  });
}

function safeErrorCode(error) {
  if (error instanceof PermanentBillingEventError) return error.code;
  if (error && typeof error === "object" && "status" in error && typeof error.status === "number") {
    if (error.status === 429) return "provider_rate_limited";
    if (error.status >= 500) return "provider_unavailable";
  }
  if (error instanceof Error && /^[a-z0-9_]{1,80}$/.test(error.message)) return error.message;
  return "billing_reconciliation_failed";
}

function retryAfterFrom(error) {
  const retryAfter = error && typeof error === "object" && "headers" in error
    ? error.headers?.get?.("retry-after")
    : null;
  const seconds = Number(retryAfter);
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(2 * 60 * 60_000, seconds * 1_000) : null;
}

function isDatabaseFailure(error) {
  if (!error || typeof error !== "object") return false;
  const code = "code" in error && typeof error.code === "string" ? error.code : "";
  if ("severity" in error && /^[0-9A-Z]{5}$/.test(code)) return true;
  return /^(ECONN|EPIPE|ETIMEDOUT|EHOST|ENET|57P01)/.test(code);
}

async function finishEvent(pool, event, state, errorCode = null, delayMs = 0) {
  await pool.query(
    `UPDATE billing_events
        SET state = $3,
            due_at = CASE WHEN $3 = 'pending' THEN now() + ($4::int * interval '1 millisecond') ELSE due_at END,
            completed_at = CASE WHEN $3 = 'done' THEN now() ELSE completed_at END,
            last_error_code = $5,
            lease_token = NULL,
            lease_until = NULL
      WHERE webhook_id = $1 AND lease_token = $2`,
    [event.webhook_id, event.leaseToken, state, delayMs, errorCode],
  );
}

async function markUnstartedPending(pool, events) {
  if (!events.length) return;
  await transaction(pool, async (client) => {
    for (const event of events) {
      await client.query(
        `UPDATE billing_events SET state = 'pending', due_at = now(), lease_token = NULL, lease_until = NULL
          WHERE webhook_id = $1 AND lease_token = $2 AND state = 'processing'`,
        [event.webhook_id, event.leaseToken],
      );
    }
  });
}

export async function processBillingInbox({ pool, provider, config, now = new Date(), limit = MAX_EVENTS_PER_TICK, clock = () => Date.now() }) {
  if (!provider || !config) return { claimed: 0, processed: 0, retried: 0, dead: 0 };
  const claimed = await claimDueEvents(pool, now, limit);
  let processed = 0;
  let retried = 0;
  let dead = 0;
  const started = clock();
  for (let index = 0; index < claimed.length; index += 1) {
    if (index > 0 && clock() - started >= MAX_STARTED_WORK_MS) {
      await markUnstartedPending(pool, claimed.slice(index));
      break;
    }
    const event = claimed[index];
    try {
      await reconcileBillingEvent({ event, provider, config, pool, now });
      await finishEvent(pool, event, "done");
      processed += 1;
    } catch (error) {
      const code = safeErrorCode(error);
      if (error instanceof PermanentBillingEventError || event.attempts >= RETRY_DELAYS_MS.length + 1) {
        await finishEvent(pool, event, "dead", code);
        dead += 1;
        continue;
      }
      const delayMs = retryAfterFrom(error) ?? RETRY_DELAYS_MS[Math.min(event.attempts - 1, RETRY_DELAYS_MS.length - 1)];
      await finishEvent(pool, event, "pending", code, delayMs);
      retried += 1;
    }
  }
  return { claimed: claimed.length, processed, retried, dead };
}

export async function pruneBillingRows(pool, { now = new Date(), limit = 100 } = {}) {
  const removed = await transaction(pool, async (client) => {
    const events = await client.query(
      `WITH doomed AS (
         SELECT webhook_id FROM billing_events
          WHERE state = 'done' AND completed_at < $1::timestamptz - interval '30 days'
          ORDER BY completed_at LIMIT $2
       )
       DELETE FROM billing_events e USING doomed d WHERE e.webhook_id = d.webhook_id
       RETURNING e.webhook_id`,
      [now, limit],
    );
    const dedupes = await client.query(
      `WITH doomed AS (
         SELECT webhook_id FROM billing_webhook_dedupes
          WHERE expires_at < $1 ORDER BY expires_at LIMIT $2
       )
       DELETE FROM billing_webhook_dedupes d USING doomed x WHERE d.webhook_id = x.webhook_id
       RETURNING d.webhook_id`,
      [now, limit],
    );
    const attempts = await client.query(
      `WITH doomed AS (
         SELECT id FROM checkout_attempts
          WHERE status IN ('confirmed', 'failed', 'expired')
            AND plan NOT IN ('starter','max') AND updated_at < $1::timestamptz - interval '30 days'
          ORDER BY updated_at LIMIT $2
       )
       DELETE FROM checkout_attempts a USING doomed d WHERE a.id = d.id
       RETURNING a.id`,
      [now, limit],
    );
    return { events: events.rowCount, webhookIds: dedupes.rowCount, attempts: attempts.rowCount };
  });
  return removed;
}

export async function reconcileStaleSubscriptions({ pool, provider, config, now = new Date(), limit = 50 }) {
  if (!provider || !config) return { checked: 0, failed: 0 };
  const lockClient = await pool.connect();
  let ownsLock = false;
  let checked = 0;
  let failed = 0;
  try {
    const lock = await lockClient.query("SELECT pg_try_advisory_lock($1, $2) AS locked", BILLING_RECONCILIATION_LOCK_KEY);
    ownsLock = lock.rows[0]?.locked === true;
    if (!ownsLock) return { checked: 0, failed: 0, skipped: true };
    const stale = await pool.query(
      `SELECT provider_subscription_id
         FROM billing_subscriptions
        WHERE last_verified_at < $1::timestamptz - interval '24 hours'
        ORDER BY last_verified_at, provider_subscription_id
        LIMIT $2`,
      [now, Math.min(50, limit)],
    );
    for (const row of stale.rows) {
      try {
        await reconcileBillingEvent({
          event: {
            event_type: "billing.current_state_reconciled",
            provider_event_at: now,
            resource_type: "subscription",
            resource_id: row.provider_subscription_id,
            subscription_id: row.provider_subscription_id,
          },
          provider,
          config,
          pool,
          now,
        });
        await pool.query(
          `UPDATE billing_subscriptions SET last_verified_at = $2, updated_at = now()
            WHERE provider_subscription_id = $1`,
          [row.provider_subscription_id, now],
        );
        checked += 1;
      } catch (error) {
        if (isDatabaseFailure(error)) throw error;
        failed += 1;
      }
    }
    return { checked, failed };
  } finally {
    if (ownsLock) await lockClient.query("SELECT pg_advisory_unlock($1, $2)", BILLING_RECONCILIATION_LOCK_KEY).catch(() => undefined);
    lockClient.release();
  }
}
