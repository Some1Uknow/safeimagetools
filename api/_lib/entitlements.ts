import type { Pool, PoolClient } from "pg";

export const PREMIUM_MONTHLY_QUOTA = 200;

export interface EntitlementUsage {
  total: number;
  used: number;
  reserved: number;
  remaining: number;
  resetsAt: string | null;
}

function utcMonthStart(anchor: Date, monthOffset: number): Date {
  const absoluteMonth = anchor.getUTCFullYear() * 12 + anchor.getUTCMonth() + monthOffset;
  const year = Math.floor(absoluteMonth / 12);
  const month = absoluteMonth % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(
    year,
    month,
    Math.min(anchor.getUTCDate(), lastDay),
    anchor.getUTCHours(),
    anchor.getUTCMinutes(),
    anchor.getUTCSeconds(),
    anchor.getUTCMilliseconds(),
  ));
}

export function currentEntitlementWindow(anchorValue: Date | string, nowValue: Date | string = new Date()) {
  const anchor = new Date(anchorValue);
  const now = new Date(nowValue);
  if (!Number.isFinite(anchor.getTime()) || !Number.isFinite(now.getTime()) || now < anchor) return null;

  let index = (now.getUTCFullYear() - anchor.getUTCFullYear()) * 12 + now.getUTCMonth() - anchor.getUTCMonth();
  while (index > 0 && utcMonthStart(anchor, index) > now) index -= 1;
  while (utcMonthStart(anchor, index + 1) <= now) index += 1;
  return {
    periodIndex: index,
    startsAt: utcMonthStart(anchor, index),
    endsAt: utcMonthStart(anchor, index + 1),
  };
}

export async function currentEntitlementUsage(
  db: Pool | PoolClient,
  userId: string,
  now = new Date(),
): Promise<EntitlementUsage> {
  const subscription = await db.query<{
    billing_cycle_anchor_at: Date | null;
    last_confirmed_paid_through: Date | null;
    provider_status: string;
    access_block_reason: string | null;
    monthly_credit_allowance: number;
  }>(
    `SELECT c.billing_cycle_anchor_at,
            s.last_confirmed_paid_through,
            s.provider_status,
            s.access_block_reason, s.monthly_credit_allowance
       FROM billing_customers c
       LEFT JOIN billing_subscriptions s ON s.user_id = c.user_id
      WHERE c.user_id = $1
      ORDER BY CASE WHEN s.provider_status IN ('pending','active','past_due','on_hold','paused') THEN 0
                    WHEN s.provider_status = 'cancelled' AND (s.last_confirmed_paid_through IS NULL OR s.last_confirmed_paid_through > $2) THEN 1 ELSE 2 END,
               s.updated_at DESC NULLS LAST
      LIMIT 1`,
    [userId, now],
  );
  const row = subscription.rows[0];
  const paidThrough = row?.last_confirmed_paid_through ? new Date(row.last_confirmed_paid_through) : null;
  const eligibleStatus = row?.provider_status && ["active", "cancelled", "past_due", "on_hold", "paused"].includes(row.provider_status);
  if (
    !row?.billing_cycle_anchor_at || !eligibleStatus || !paidThrough || paidThrough <= now || row.access_block_reason
  ) {
    return { total: 0, used: 0, reserved: 0, remaining: 0, resetsAt: null };
  }

  const window = currentEntitlementWindow(row.billing_cycle_anchor_at, now);
  if (!window) return { total: 0, used: 0, reserved: 0, remaining: 0, resetsAt: null };
  const inserted = await db.query(
    `INSERT INTO entitlement_periods (user_id, period_index, period_start, period_end, quota)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (user_id, period_index) DO NOTHING`,
    [userId, window.periodIndex, window.startsAt, window.endsAt, row.monthly_credit_allowance],
  );
  if (inserted.rowCount) await db.query(`INSERT INTO ai_credit_ledger(user_id,entry_key,kind,amount,period_index)
    VALUES ($1,$2,'subscription_refresh',$3,$4) ON CONFLICT(entry_key) DO NOTHING`,
    [userId,`refresh:${userId}:${window.periodIndex}`,row.monthly_credit_allowance,window.periodIndex]);
  const period = await db.query<{ quota: number; consumed: number; reserved: number; period_end: Date }>(
    `SELECT quota, consumed, reserved, period_end
       FROM entitlement_periods
      WHERE user_id = $1 AND period_index = $2`,
    [userId, window.periodIndex],
  );
  const current = period.rows[0];
  if (!current) throw new Error("entitlement_period_unavailable");
  return {
    total: current.quota,
    used: current.consumed,
    reserved: current.reserved,
    remaining: Math.max(0, current.quota - current.consumed - current.reserved),
    resetsAt: new Date(current.period_end).toISOString(),
  };
}

export async function getAccessSnapshot(db: Pool | PoolClient, userId: string, now = new Date()) {
  const result = await db.query<{
    provider_status: string;
    product_id: string;
    plan: "monthly" | "yearly";
    last_confirmed_paid_through: Date | null;
    cancel_at_period_end: boolean;
    cancellation_effective_at: Date | null;
    access_block_reason: string | null;
    last_verified_at: Date;
  }>(
    `SELECT provider_status, product_id, plan, last_confirmed_paid_through,
            cancel_at_period_end, cancellation_effective_at, access_block_reason, last_verified_at
       FROM billing_subscriptions
      WHERE user_id = $1
      ORDER BY CASE WHEN provider_status IN ('pending','active','past_due','on_hold','paused') THEN 0
                    WHEN provider_status = 'cancelled' AND (last_confirmed_paid_through IS NULL OR last_confirmed_paid_through > $2) THEN 1 ELSE 2 END,
               updated_at DESC
      LIMIT 1`,
    [userId, now],
  );
  const row = result.rows[0];
  const paidThrough = row?.last_confirmed_paid_through ? new Date(row.last_confirmed_paid_through) : null;
  const premiumActive = Boolean(
    row && paidThrough && paidThrough > now && !row.access_block_reason &&
    ["active", "cancelled", "past_due", "on_hold", "paused"].includes(row.provider_status),
  );
  const usage = await currentEntitlementUsage(db, userId, now);
  const purchased = await db.query<{ remaining: string }>(
    `SELECT COALESCE(sum(credits-consumed-reserved),0) AS remaining FROM purchased_credit_grants WHERE user_id=$1 AND NOT blocked`, [userId]);
  const purchasedRemaining = Number(purchased.rows[0]?.remaining ?? 0);
  return {
    purchasedCredits: purchasedRemaining,
    aiCreditsRemaining: purchasedRemaining + (premiumActive ? usage.remaining : 0),
    premiumActive,
    subscriptionState: row?.provider_status ?? null,
    checkoutBlocked: Boolean(row && (["pending", "active", "past_due", "on_hold", "paused"].includes(row.provider_status) ||
      (row.provider_status === "cancelled" && (!paidThrough || paidThrough > now)))),
    paidThrough: paidThrough?.toISOString() ?? null,
    plan: row?.plan ?? null,
    renewalAt: row?.provider_status === "active" && !row.cancel_at_period_end ? paidThrough?.toISOString() ?? null : null,
    cancelAtPeriodEnd: row?.cancel_at_period_end ?? false,
    usage: premiumActive ? usage : { total: 0, used: 0, reserved: 0, remaining: 0, resetsAt: null },
    accessFresh: row ? new Date(row.last_verified_at).getTime() >= now.getTime() - 24 * 60 * 60 * 1_000 : false,
  };
}
