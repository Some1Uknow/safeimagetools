import { ImageApiError } from "./image-types.ts";
import type { PoolClient } from "pg";
import { getAccessSnapshot } from "./entitlements.ts";

/** Caller holds a transaction. Account lock serializes spending with payment adjustments. */
export async function reserveAiCredit(db: PoolClient, userId: string, renderId: string, now = new Date()) {
  await db.query('SELECT id FROM "user" WHERE id = $1 FOR UPDATE', [userId]);
  const paid = await db.query<{ credit_consumed: boolean }>(
    `SELECT j.credit_consumed FROM image_jobs j JOIN image_renders r ON r.job_id=j.id
      WHERE r.id=$1 AND j.user_id=$2 FOR UPDATE OF j`, [renderId, userId]);
  if (paid.rows[0]?.credit_consumed) return true;
  const access = await getAccessSnapshot(db, userId, now);
  if (access.premiumActive && access.usage.remaining > 0 && !access.accessFresh) {
    throw new ImageApiError(503,"access_verification_stale","Your subscription credits are being verified. Try again shortly.",30);
  }
  if (access.premiumActive && access.accessFresh && access.usage.remaining > 0) {
    const period = await db.query<{ period_index: number }>(
      `UPDATE entitlement_periods SET reserved = reserved + 1, attempt_count = attempt_count + 1
        WHERE user_id = $1 AND period_start <= $2 AND period_end > $2 AND consumed + reserved < quota
        RETURNING period_index`, [userId, now]);
    if (period.rows[0]) {
      const index = period.rows[0].period_index;
      await db.query('INSERT INTO ai_credit_reservations(render_id,user_id,period_index) VALUES ($1,$2,$3)', [renderId,userId,index]);
      await db.query(`INSERT INTO ai_credit_ledger(user_id,entry_key,kind,amount,render_id,period_index) VALUES ($1,$2,'reserve',-1,$3,$4)`, [userId,`reserve:${renderId}`,renderId,index]);
      return true;
    }
  }
  const grant = await db.query<{ payment_id: string }>(
    `SELECT payment_id FROM purchased_credit_grants WHERE user_id = $1 AND NOT blocked AND consumed + reserved < credits
      ORDER BY created_at, payment_id LIMIT 1 FOR UPDATE`, [userId]);
  if (!grant.rows[0]) return false;
  const paymentId = grant.rows[0].payment_id;
  await db.query('UPDATE purchased_credit_grants SET reserved = reserved + 1 WHERE payment_id = $1', [paymentId]);
  await db.query('INSERT INTO ai_credit_reservations(render_id,user_id,payment_id) VALUES ($1,$2,$3)', [renderId,userId,paymentId]);
  await db.query(`INSERT INTO ai_credit_ledger(user_id,entry_key,kind,amount,render_id,payment_id) VALUES ($1,$2,'reserve',-1,$3,$4)`, [userId,`reserve:${renderId}`,renderId,paymentId]);
  return true;
}

/** Called in the same transaction as the render's ready/failed transition. */
export async function settleAiCredit(db: PoolClient, renderId: string, success: boolean) {
  // Serialize successful variants on their source job; only the first can consume.
  const job = success ? await db.query<{ id: string; credit_consumed: boolean }>(
    `SELECT j.id,j.credit_consumed FROM image_jobs j JOIN image_renders r ON r.job_id=j.id
      WHERE r.id=$1 FOR UPDATE OF j`, [renderId]) : null;
  const charge = success && !job?.rows[0]?.credit_consumed;
  const result = await db.query<{ user_id: string; period_index: number | null; payment_id: string | null; state: string }>(
    'SELECT * FROM ai_credit_reservations WHERE render_id = $1 FOR UPDATE', [renderId]);
  const row = result.rows[0];
  if (!row || row.state !== 'reserved') return;
  if (row.payment_id) {
    const grant = await db.query<{ blocked: boolean }>('SELECT blocked FROM purchased_credit_grants WHERE payment_id = $1 FOR UPDATE',[row.payment_id]);
    if (charge && grant.rows[0]?.blocked) throw new Error('credit_payment_blocked');
    await db.query('UPDATE purchased_credit_grants SET reserved = reserved - 1, consumed = consumed + $2 WHERE payment_id = $1',[row.payment_id,charge ? 1 : 0]);
  } else {
    if (charge) {
      const eligible = await db.query(`SELECT 1 FROM billing_subscriptions WHERE user_id=$1 AND access_block_reason IS NULL
        AND last_confirmed_paid_through > now() AND provider_status IN ('active','cancelled','past_due','on_hold','paused') FOR SHARE`,[row.user_id]);
      if (!eligible.rowCount) throw new Error('credit_subscription_blocked');
    }
    await db.query('UPDATE entitlement_periods SET reserved = reserved - 1, consumed = consumed + $3 WHERE user_id = $1 AND period_index = $2',[row.user_id,row.period_index,charge ? 1 : 0]);
  }
  if (charge && job?.rows[0]) await db.query('UPDATE image_jobs SET credit_consumed=true WHERE id=$1', [job.rows[0].id]);
  await db.query('UPDATE ai_credit_reservations SET state = $2, settled_at = now() WHERE render_id=$1',[renderId,charge ? 'consumed' : 'released']);
  await db.query(`INSERT INTO ai_credit_ledger(user_id,entry_key,kind,amount,payment_id,render_id,period_index)
    VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(entry_key) DO NOTHING`,[row.user_id,`settle:${renderId}`,charge ? 'consume' : 'release',charge ? 0 : 1,row.payment_id,renderId,row.period_index]);
}
