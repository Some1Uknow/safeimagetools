import type { Pool } from "pg";
import type DodoPayments from "dodopayments";
import type { BillingConfig } from "./billing.ts";
import { CREDIT_PACKS } from "../../lib/premium-pricing.ts";

type Provider = Pick<DodoPayments, "payments" | "refunds" | "disputes">;
type Reference = { resource_type: string; resource_id: string | null; subscription_id: string | null; provider_event_at: Date };

/** Reconcile current provider facts, never the event payload's claimed balance. */
export async function reconcilePurchasedCredits(event: Reference, provider: Provider, config: BillingConfig, pool: Pool): Promise<boolean> {
  if (event.subscription_id || !event.resource_id || !["payment","refund","dispute"].includes(event.resource_type)) return false;
  let paymentId = event.resource_id;
  if (event.resource_type === "refund" && paymentId.startsWith("ref_")) paymentId = (await provider.refunds.retrieve(paymentId)).payment_id;
  if (event.resource_type === "dispute" && /^(dp_|dsp_|dis_)/.test(paymentId)) paymentId = (await provider.disputes.retrieve(paymentId)).payment_id;
  const payment = await provider.payments.retrieve(paymentId);
  if (payment.subscription_id || payment.is_multi_subscription) return false;
  const cart = payment.product_cart;
  if (!cart || cart.length !== 1 || cart[0].quantity !== 1) return true;
  const offer = config.starterProductId && cart[0].product_id === config.starterProductId ? "starter" : config.maxProductId && cart[0].product_id === config.maxProductId ? "max" : null;
  if (!offer) return true;
  if (payment.payment_id !== paymentId || payment.business_id !== config.businessId || payment.currency !== "USD" ||
      payment.status !== "succeeded" || payment.total_amount - (payment.tax ?? 0) !== CREDIT_PACKS[offer].amountCents || payment.is_update_payment_method) return true;
  const userId = payment.metadata?.iloveimg_user_id;
  const attemptId = payment.metadata?.iloveimg_attempt_id;
  if (!userId || !attemptId) throw new Error("purchase_metadata_missing");
  // Any completed partial refund revokes this pack's unspent balance; spent credits never take other grants negative.
  const refunded = payment.refund_status === "full" || payment.refund_status === "partial";
  const disputed = payment.disputes.some(d => !["dispute_won","dispute_cancelled"].includes(d.dispute_status));
  const blocked = refunded || disputed;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SET LOCAL statement_timeout = '5s'");
    await client.query('SELECT id FROM "user" WHERE id=$1 FOR UPDATE',[userId]);
    const previous = await client.query<{ blocked: boolean; provider_event_at: Date; user_id: string; product_id: string; customer_id: string | null; checkout_session_id: string | null; checkout_attempt_id: string | null }>(
      'SELECT * FROM purchased_credit_grants WHERE payment_id=$1 FOR UPDATE',[paymentId]);
    const row = previous.rows[0];
    if (row && (row.user_id !== userId || row.product_id !== cart[0].product_id)) throw new Error("purchase_owner_mismatch");
    if (row?.checkout_session_id) {
      if (row.customer_id !== payment.customer.customer_id || row.checkout_session_id !== payment.checkout_session_id || row.checkout_attempt_id !== attemptId) throw new Error("purchase_owner_mismatch");
    } else {
      const mapping = await client.query(`SELECT 1 FROM billing_customers c JOIN checkout_attempts a ON a.user_id=c.user_id
        WHERE c.user_id=$1 AND c.customer_id=$2 AND c.creation_state='ready' AND a.id=$3 AND a.plan=$4
          AND a.provider_session_id=$5`,[userId,payment.customer.customer_id,attemptId,offer,payment.checkout_session_id]);
      if (!mapping.rowCount) {
        // Older deployments may already have pruned the checkout attempt. An
        // existing, originally verified payment grant is durable identity evidence;
        // require its exact account/product plus the current customer mapping.
        const historical = row ? await client.query(
          "SELECT 1 FROM billing_customers WHERE user_id=$1 AND customer_id=$2 AND creation_state='ready'",
          [userId,payment.customer.customer_id]) : { rowCount: 0 };
        if (!historical.rowCount) throw new Error("purchase_owner_mismatch");
      }
    }
    if (row && !row.checkout_session_id) await client.query(
      'UPDATE purchased_credit_grants SET customer_id=$2,checkout_session_id=$3,checkout_attempt_id=$4 WHERE payment_id=$1',
      [paymentId,payment.customer.customer_id,payment.checkout_session_id,attemptId]);
    // Late success deliveries cannot restore a newer refund or dispute decision.
    if (row && new Date(row.provider_event_at) >= event.provider_event_at && (!blocked || row.blocked)) { await client.query('COMMIT'); return true; }
    await client.query(`INSERT INTO purchased_credit_grants(payment_id,user_id,product_id,credits,blocked,block_reason,provider_event_at,customer_id,checkout_session_id,checkout_attempt_id)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT(payment_id) DO UPDATE SET customer_id=EXCLUDED.customer_id,checkout_session_id=EXCLUDED.checkout_session_id,checkout_attempt_id=EXCLUDED.checkout_attempt_id,blocked=EXCLUDED.blocked,block_reason=EXCLUDED.block_reason,provider_event_at=GREATEST(purchased_credit_grants.provider_event_at,EXCLUDED.provider_event_at)`,
      [paymentId,userId,cart[0].product_id,CREDIT_PACKS[offer].credits,blocked,refunded ? 'refund' : disputed ? 'dispute' : null,event.provider_event_at,payment.customer.customer_id,payment.checkout_session_id,attemptId]);
    if (!row) await client.query(`INSERT INTO ai_credit_ledger(user_id,entry_key,kind,amount,payment_id) VALUES ($1,$2,'purchase',$3,$4) ON CONFLICT(entry_key) DO NOTHING`,[userId,`purchase:${paymentId}`,CREDIT_PACKS[offer].credits,paymentId]);
    if ((!row && blocked) || (row && row.blocked !== blocked)) await client.query(`INSERT INTO ai_credit_ledger(user_id,entry_key,kind,amount,payment_id) VALUES ($1,$2,$3,0,$4) ON CONFLICT(entry_key) DO NOTHING`,[userId,`adjust:${paymentId}:${event.provider_event_at.toISOString()}`,blocked ? 'block' : 'restore',paymentId]);
    await client.query(`UPDATE checkout_attempts SET status='confirmed',lease_token=NULL,lease_until=NULL,updated_at=now() WHERE id=$1 AND user_id=$2`,[attemptId,userId]);
    await client.query('COMMIT');
    return true;
  } catch(error) { await client.query('ROLLBACK'); throw error; } finally { client.release(); }
}
