import { createHash } from "node:crypto";
import type { PoolClient } from "pg";
import { getAccessSnapshot } from "./entitlements.ts";
import { BillingError } from "./billing.ts";

export type PaidBatchTask = "resize" | "compress" | "convert" | "crop" | "watermark";
export type BatchCreditState = "reserved" | "consumed" | "released" | "settled" | "expired";

const RESERVATION_TTL_HOURS = 6;

function requestHash(task: PaidBatchTask, itemIds: readonly string[], fingerprint: string) {
  return createHash("sha256").update(JSON.stringify({ task, itemIds, fingerprint })).digest("hex");
}

async function lockUser(db: PoolClient, userId: string) {
  const result = await db.query('SELECT id FROM "user" WHERE id = $1 FOR UPDATE', [userId]);
  if (!result.rowCount) throw new BillingError(404, "account_not_found", "Your account could not be found.");
}

async function releaseSource(db: PoolClient, row: { user_id: string; period_index: number | null; payment_id: string | null }) {
  const result = row.payment_id
    ? await db.query("UPDATE purchased_credit_grants SET reserved = reserved - 1 WHERE payment_id = $1 AND reserved > 0", [row.payment_id])
    : await db.query("UPDATE entitlement_periods SET reserved = reserved - 1 WHERE user_id = $1 AND period_index = $2 AND reserved > 0", [row.user_id, row.period_index]);
  if (result.rowCount !== 1) throw new Error("batch_credit_reservation_invariant");
}

async function addLedgerEntry(
  db: PoolClient,
  operationId: string,
  itemId: string,
  userId: string,
  kind: "reserve" | "consume" | "release",
  amount: number,
  source: { period_index: number | null; payment_id: string | null },
) {
  const phase = kind === "reserve" ? "reserve" : kind === "consume" ? "consume" : "release";
  await db.query(
    `INSERT INTO ai_credit_ledger(user_id,entry_key,kind,amount,payment_id,period_index,batch_operation_id,batch_item_id)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(entry_key) DO NOTHING`,
    [userId, `batch:${phase}:${operationId}:${itemId}`, kind, amount, source.payment_id, source.period_index, operationId, itemId],
  );
}

/** Release abandoned operations while holding the same per-account lock as all credit spending. */
export async function expireBatchCreditOperations(db: PoolClient, userId: string, now = new Date()): Promise<number> {
  await lockUser(db, userId);
  const expired = await db.query<{ id: string }>(
    `SELECT id FROM batch_credit_operations
      WHERE user_id = $1 AND state = 'reserved' AND expires_at <= $2
      ORDER BY expires_at, id FOR UPDATE`,
    [userId, now],
  );
  let released = 0;
  for (const operation of expired.rows) {
    const items = await db.query<{ item_id: string; user_id: string; period_index: number | null; payment_id: string | null }>(
      `SELECT item_id,user_id,period_index,payment_id FROM batch_credit_operation_items
        WHERE operation_id = $1 AND state = 'reserved' FOR UPDATE`,
      [operation.id],
    );
    for (const item of items.rows) {
      await releaseSource(db, item);
      await db.query("UPDATE batch_credit_operation_items SET state='released', settled_at=$3 WHERE operation_id=$1 AND item_id=$2", [operation.id, item.item_id, now]);
      await addLedgerEntry(db, operation.id, item.item_id, userId, "release", 1, item);
      released += 1;
    }
    await db.query(
      `UPDATE batch_credit_operations SET state='expired',reserved_credits=0,settled_at=$2 WHERE id=$1`,
      [operation.id, now],
    );
  }
  return released;
}

export async function reserveBatchCredits(
  db: PoolClient,
  userId: string,
  operationId: string,
  task: PaidBatchTask,
  fingerprint: string,
  itemIds: readonly string[],
  now = new Date(),
) {
  if (!/^[0-9a-f]{64}$/.test(fingerprint)) {
    throw new BillingError(400, "invalid_batch_fingerprint", "This batch could not be verified. Refresh the page and try again.");
  }
  if (itemIds.length < 1 || itemIds.length > 100 || new Set(itemIds).size !== itemIds.length) {
    throw new BillingError(400, "invalid_batch_credit_items", "Choose between 1 and 100 unique batch items.");
  }
  await lockUser(db, userId);
  await expireBatchCreditOperations(db, userId, now);

  const hash = requestHash(task, itemIds, fingerprint);
  const previous = await db.query<{
    user_id: string; request_hash: string; max_credits: number; reserved_credits: number;
    consumed_credits: number; state: BatchCreditState; expires_at: Date;
  }>("SELECT user_id,request_hash,max_credits,reserved_credits,consumed_credits,state,expires_at FROM batch_credit_operations WHERE id=$1 FOR UPDATE", [operationId]);
  const existing = previous.rows[0];
  if (existing) {
    if (existing.user_id !== userId || existing.request_hash !== hash) {
      throw new BillingError(409, "batch_credit_idempotency_conflict", "This batch payment request has already been used. Start the batch again.");
    }
    return { operationId, maxCredits: existing.max_credits, reservedCredits: existing.reserved_credits, consumedCredits: existing.consumed_credits, state: existing.state, expiresAt: new Date(existing.expires_at).toISOString(), reused: true };
  }

  const activeDuplicate = await db.query<{ id: string }>(
    `SELECT id FROM batch_credit_operations
      WHERE user_id=$1 AND fingerprint=$2 AND state='reserved' AND expires_at>$3
      LIMIT 1 FOR UPDATE`,
    [userId, fingerprint, now],
  );
  if (activeDuplicate.rowCount) {
    throw new BillingError(409, "batch_already_running", "This batch is already running in another tab. Wait for it to finish before submitting it again.");
  }

  const access = await getAccessSnapshot(db, userId, now);
  if (access.premiumActive && access.usage.remaining > 0 && !access.accessFresh) {
    throw new BillingError(503, "access_verification_stale", "Your subscription credits are being verified. Try again shortly.", 30);
  }
  const requested = itemIds.length;
  const monthlyAvailable = access.premiumActive ? access.usage.remaining : 0;
  if (monthlyAvailable + access.purchasedCredits < requested) {
    throw new BillingError(402, "insufficient_credits", `This batch can use up to ${requested} credits, but your available balance is ${monthlyAvailable + access.purchasedCredits}.`);
  }

  const monthlyCount = Math.min(monthlyAvailable, requested);
  let monthlyPeriodIndex: number | null = null;
  if (monthlyCount > 0) {
    const period = await db.query<{ period_index: number }>(
      `SELECT period_index FROM entitlement_periods
        WHERE user_id=$1 AND period_start <= $2 AND period_end > $2
        ORDER BY period_index DESC LIMIT 1 FOR UPDATE`,
      [userId, now],
    );
    monthlyPeriodIndex = period.rows[0]?.period_index ?? null;
    if (monthlyPeriodIndex === null) throw new Error("entitlement_period_unavailable");
  }

  const grants = monthlyCount < requested ? await db.query<{ payment_id: string; available: number }>(
    `SELECT payment_id,credits-consumed-reserved AS available FROM purchased_credit_grants
      WHERE user_id=$1 AND NOT blocked AND consumed + reserved < credits
      ORDER BY created_at,payment_id FOR UPDATE`,
    [userId],
  ) : { rows: [] as Array<{ payment_id: string; available: number }> };

  await db.query(
    `INSERT INTO batch_credit_operations(id,user_id,task,fingerprint,request_hash,max_credits,reserved_credits,state,expires_at)
     VALUES ($1,$2,$3,$4,$5,$6,$6,'reserved',$7)`,
    [operationId, userId, task, fingerprint, hash, requested, new Date(now.getTime() + RESERVATION_TTL_HOURS * 60 * 60 * 1_000)],
  );

  const monthlyItemIds = itemIds.slice(0, monthlyCount);
  if (monthlyCount > 0) {
    const updated = await db.query(
      `UPDATE entitlement_periods SET reserved=reserved+$3
        WHERE user_id=$1 AND period_index=$2 AND consumed+reserved+$3 <= quota`,
      [userId, monthlyPeriodIndex, monthlyCount],
    );
    if (updated.rowCount !== 1) throw new BillingError(402, "insufficient_credits", "Your monthly credits changed. Refresh your balance and try again.");
    for (const itemId of monthlyItemIds) {
      await db.query("INSERT INTO batch_credit_operation_items(operation_id,user_id,item_id,period_index) VALUES($1,$2,$3,$4)", [operationId, userId, itemId, monthlyPeriodIndex]);
      await addLedgerEntry(db, operationId, itemId, userId, "reserve", -1, { period_index: monthlyPeriodIndex, payment_id: null });
    }
  }
  let itemOffset = monthlyCount;
  for (const grant of grants.rows) {
    if (itemOffset >= requested) break;
    const count = Math.min(Number(grant.available), requested - itemOffset);
    if (count <= 0) continue;
    const updated = await db.query("UPDATE purchased_credit_grants SET reserved=reserved+$2 WHERE payment_id=$1 AND NOT blocked AND consumed+reserved+$2 <= credits", [grant.payment_id, count]);
    if (updated.rowCount !== 1) throw new BillingError(402, "insufficient_credits", "Your purchased credits changed. Refresh your balance and try again.");
    for (const itemId of itemIds.slice(itemOffset, itemOffset + count)) {
      await db.query("INSERT INTO batch_credit_operation_items(operation_id,user_id,item_id,payment_id) VALUES($1,$2,$3,$4)", [operationId, userId, itemId, grant.payment_id]);
      await addLedgerEntry(db, operationId, itemId, userId, "reserve", -1, { period_index: null, payment_id: grant.payment_id });
    }
    itemOffset += count;
  }
  if (itemOffset !== requested) throw new Error("batch_credit_allocation_invariant");
  const expiresAt = new Date(now.getTime() + RESERVATION_TTL_HOURS * 60 * 60 * 1_000).toISOString();
  return { operationId, maxCredits: requested, reservedCredits: requested, consumedCredits: 0, state: "reserved" as const, expiresAt, reused: false };
}

export async function settleBatchCreditItem(
  db: PoolClient,
  userId: string,
  operationId: string,
  itemId: string,
  success: boolean,
  now = new Date(),
) {
  await lockUser(db, userId);
  const operation = await db.query<{ state: BatchCreditState }>(
    "SELECT state FROM batch_credit_operations WHERE id=$1 AND user_id=$2 FOR UPDATE",
    [operationId, userId],
  );
  if (!operation.rowCount) throw new BillingError(404, "batch_credit_operation_not_found", "This batch credit reservation could not be found.");
  const itemResult = await db.query<{ user_id: string; period_index: number | null; payment_id: string | null; state: BatchCreditState }>(
    "SELECT user_id,period_index,payment_id,state FROM batch_credit_operation_items WHERE operation_id=$1 AND item_id=$2 FOR UPDATE",
    [operationId, itemId],
  );
  const item = itemResult.rows[0];
  if (!item) throw new BillingError(404, "batch_credit_item_not_found", "This image has no reserved credit.");
  if (item.state === "consumed") return { operationId, itemId, state: "consumed" as const, consumed: true, reused: true };
  if (item.state === "released") return { operationId, itemId, state: "released" as const, consumed: false, reused: true };
  if (operation.rows[0].state !== "reserved") return { operationId, itemId, state: operation.rows[0].state, consumed: false, reused: true };

  let blocked = false;
  if (success && item.payment_id) {
    const grant = await db.query<{ blocked: boolean }>("SELECT blocked FROM purchased_credit_grants WHERE payment_id=$1 FOR UPDATE", [item.payment_id]);
    blocked = Boolean(grant.rows[0]?.blocked);
  }
  if (success && item.period_index !== null) {
    const eligible = await db.query(
      `SELECT 1 FROM billing_subscriptions WHERE user_id=$1 AND access_block_reason IS NULL
        AND last_confirmed_paid_through > $2 AND provider_status IN ('active','cancelled','past_due','on_hold','paused')
        FOR SHARE`,
      [userId, now],
    );
    if (!eligible.rowCount) {
      throw new BillingError(409, "batch_subscription_blocked", "Your subscription access changed while this batch was running. The result was not made available.");
    }
  }
  if (success && !blocked) {
    const updated = item.payment_id
      ? await db.query("UPDATE purchased_credit_grants SET reserved=reserved-1,consumed=consumed+1 WHERE payment_id=$1 AND NOT blocked AND reserved>0", [item.payment_id])
      : await db.query("UPDATE entitlement_periods SET reserved=reserved-1,consumed=consumed+1 WHERE user_id=$1 AND period_index=$2 AND reserved>0", [item.user_id, item.period_index]);
    if (updated.rowCount !== 1) throw new Error("batch_credit_settlement_invariant");
    await db.query("UPDATE batch_credit_operation_items SET state='consumed',settled_at=$3 WHERE operation_id=$1 AND item_id=$2", [operationId, itemId, now]);
    await db.query("UPDATE batch_credit_operations SET reserved_credits=reserved_credits-1,consumed_credits=consumed_credits+1 WHERE id=$1", [operationId]);
    await addLedgerEntry(db, operationId, itemId, userId, "consume", 0, item);
    return { operationId, itemId, state: "consumed" as const, consumed: true, reused: false };
  }

  await releaseSource(db, item);
  await db.query("UPDATE batch_credit_operation_items SET state='released',settled_at=$3 WHERE operation_id=$1 AND item_id=$2", [operationId, itemId, now]);
  await db.query("UPDATE batch_credit_operations SET reserved_credits=reserved_credits-1 WHERE id=$1", [operationId]);
  await addLedgerEntry(db, operationId, itemId, userId, "release", 1, item);
  return { operationId, itemId, state: "released" as const, consumed: false, reused: false, blocked };
}

export async function finishBatchCreditOperation(db: PoolClient, userId: string, operationId: string, now = new Date()) {
  await lockUser(db, userId);
  const operationResult = await db.query<{ state: BatchCreditState; expires_at: Date }>(
    "SELECT state,expires_at FROM batch_credit_operations WHERE id=$1 AND user_id=$2 FOR UPDATE",
    [operationId, userId],
  );
  const operation = operationResult.rows[0];
  if (!operation) throw new BillingError(404, "batch_credit_operation_not_found", "This batch credit reservation could not be found.");
  if (operation.state !== "reserved") return { operationId, state: operation.state, releasedCredits: 0, reused: true };
  const items = await db.query<{ item_id: string; user_id: string; period_index: number | null; payment_id: string | null }>(
    "SELECT item_id,user_id,period_index,payment_id FROM batch_credit_operation_items WHERE operation_id=$1 AND state='reserved' FOR UPDATE",
    [operationId],
  );
  for (const item of items.rows) {
    await releaseSource(db, item);
    await db.query("UPDATE batch_credit_operation_items SET state='released',settled_at=$3 WHERE operation_id=$1 AND item_id=$2", [operationId, item.item_id, now]);
    await addLedgerEntry(db, operationId, item.item_id, userId, "release", 1, item);
  }
  const state: BatchCreditState = new Date(operation.expires_at) <= now ? "expired" : "settled";
  await db.query("UPDATE batch_credit_operations SET state=$2,reserved_credits=0,settled_at=$3 WHERE id=$1", [operationId, state, now]);
  return { operationId, state, releasedCredits: items.rowCount ?? 0, reused: false };
}
