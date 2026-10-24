import { reconcilePurchasedCredits } from "./purchased-credits.ts";
import { PREMIUM_MONTHLY_CREDITS, PREMIUM_SUBSCRIPTION_TERM } from "../../lib/premium-pricing.ts";
import type { Pool, PoolClient } from "pg";
import type DodoPayments from "dodopayments";
import { isApprovedSubscriptionPrice } from "./owner-test-discount.ts";
import { getDatabasePool } from "./db.ts";
import type { BillingConfig } from "./billing.ts";

export interface VerifiedBillingEvent {
  business_id: string;
  type: string;
  timestamp?: string;
  data: Record<string, unknown>;
}

type BillingReconciliationProvider = Pick<DodoPayments, "subscriptions" | "customers" | "payments" | "refunds" | "disputes">;

export interface EventReference {
  resourceType: "subscription" | "payment" | "refund" | "dispute" | "unknown";
  resourceId: string | null;
  subscriptionId: string | null;
  malformed: boolean;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 && value.length <= 256 ? value : null;
}

export function eventReference(event: VerifiedBillingEvent): EventReference | null {
  const type = event.type;
  const data = event.data;
  if (type.startsWith("subscription.")) {
    const subscriptionId = text(data.subscription_id);
    return { resourceType: subscriptionId ? "subscription" : "unknown", resourceId: subscriptionId, subscriptionId, malformed: !subscriptionId };
  }
  if (type.startsWith("payment.")) {
    const paymentId = text(data.payment_id);
    const subscriptionId = text(data.subscription_id);
    return {
      resourceType: subscriptionId ? "subscription" : "payment",
      resourceId: subscriptionId ?? paymentId,
      subscriptionId,
      malformed: !subscriptionId && !paymentId,
    };
  }
  if (type.startsWith("refund.")) {
    const subscriptionId = text(data.subscription_id);
    const paymentId = text(data.payment_id);
    const refundId = text(data.refund_id);
    return {
      resourceType: subscriptionId ? "subscription" : "refund",
      resourceId: subscriptionId ?? paymentId ?? refundId,
      subscriptionId,
      malformed: !subscriptionId && !paymentId && !refundId,
    };
  }
  if (type.startsWith("dispute.")) {
    const subscriptionId = text(data.subscription_id);
    const paymentId = text(data.payment_id);
    const disputeId = text(data.dispute_id);
    return {
      resourceType: subscriptionId ? "subscription" : "dispute",
      resourceId: subscriptionId ?? paymentId ?? disputeId,
      subscriptionId,
      malformed: !subscriptionId && !paymentId && !disputeId,
    };
  }
  return null;
}

export async function enqueueVerifiedBillingEvent({
  webhookId,
  event,
  expectedBusinessId,
  eventTimestamp,
  pool = getDatabasePool(),
}: {
  webhookId: string;
  event: VerifiedBillingEvent;
  expectedBusinessId: string;
  eventTimestamp?: string;
  pool?: Pool;
}): Promise<{ accepted: boolean; duplicate: boolean; dead: boolean }> {
  if (event.business_id !== expectedBusinessId) return { accepted: false, duplicate: false, dead: false };
  const reference = eventReference(event);
  if (!reference) return { accepted: false, duplicate: false, dead: false };
  if (!webhookId || webhookId.length > 200 || /[\u0000-\u001f\u007f]/.test(webhookId)) {
    throw new Error("billing_webhook_id_invalid");
  }
  return billingTransaction(pool, async (client) => {
    const dedupe = await client.query(
      `INSERT INTO billing_webhook_dedupes (webhook_id, expires_at)
       VALUES ($1, now() + interval '180 days')
       ON CONFLICT (webhook_id) DO NOTHING
       RETURNING webhook_id`,
      [webhookId],
    );
    if (dedupe.rowCount === 0) return { accepted: true, duplicate: true, dead: false };
    const dead = reference.malformed || !eventTimestamp || !Number.isFinite(new Date(eventTimestamp).getTime());
    await client.query(
      `INSERT INTO billing_events (
         webhook_id, business_id, event_type, provider_event_at, resource_type, resource_id, subscription_id,
         state, last_error_code, completed_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        webhookId,
        event.business_id,
        event.type.slice(0, 128),
        eventTimestamp && Number.isFinite(new Date(eventTimestamp).getTime()) ? new Date(eventTimestamp) : null,
        reference.resourceType,
        reference.resourceId,
        reference.subscriptionId,
        dead ? "dead" : "pending",
        reference.malformed ? "signed_event_missing_resource_id" : (!eventTimestamp || !Number.isFinite(new Date(eventTimestamp).getTime()) ? "signed_event_timestamp_invalid" : null),
        dead ? new Date() : null,
      ],
    );
    return { accepted: true, duplicate: false, dead };
  });
}

export class PermanentBillingEventError extends Error {
  readonly code: string;

  constructor(code: string) {
    super(code);
    this.code = code;
    this.name = "PermanentBillingEventError";
  }
}

function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function safeDate(value: unknown): Date | null {
  if (typeof value !== "string" && !(value instanceof Date)) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

async function billingTransaction<T>(pool: Pool, work: (client: PoolClient) => Promise<T>): Promise<T> {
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

function intervalPlan(value: Record<string, unknown>, config: BillingConfig): "monthly" | "yearly" | null {
  if ((value.product_id === config.monthlyProductId || value.product_id === config.legacyMonthlyProductId) && value.payment_frequency_interval === "Month" && value.payment_frequency_count === 1) return "monthly";
  if ((value.product_id === config.yearlyProductId || value.product_id === config.legacyYearlyProductId) && value.payment_frequency_interval === "Year" && value.payment_frequency_count === 1) return "yearly";
  return null;
}

async function resolveSubscriptionId(
  event: { resource_type: string; resource_id: string | null; subscription_id: string | null },
  provider: BillingReconciliationProvider,
): Promise<string | null> {
  if (event.subscription_id) return event.subscription_id;
  if (!event.resource_id) return null;
  if (event.resource_type === "payment" || event.resource_type === "refund" || event.resource_type === "dispute") {
    const id = event.resource_id;
    try {
      if (event.resource_type === "refund" && id.startsWith("ref_")) {
        const refund = object(await provider.refunds.retrieve(id));
        const paymentId = text(refund?.payment_id);
        if (!paymentId) return null;
        const payment = object(await provider.payments.retrieve(paymentId));
        return text(payment?.subscription_id);
      }
      if (event.resource_type === "dispute" && (id.startsWith("dp_") || id.startsWith("dsp_") || id.startsWith("dis_"))) {
        const dispute = object(await provider.disputes.retrieve(id));
        const paymentId = text(dispute?.payment_id);
        if (!paymentId) return null;
        const payment = object(await provider.payments.retrieve(paymentId));
        return text(payment?.subscription_id);
      }
      const payment = object(await provider.payments.retrieve(id));
      return text(payment?.subscription_id);
    } catch (error) {
      const status = error && typeof error === "object" && "status" in error ? (error as { status?: unknown }).status : null;
      if (status === 404) return null;
      throw error;
    }
  }
  return null;
}

async function listSubscriptionPayments(provider: BillingReconciliationProvider, subscriptionId: string, periodStart: Date, periodEnd: Date) {
  const payments: Array<Record<string, unknown>> = [];
  const page = provider.payments.list({ subscription_id: subscriptionId, page_size: 100, page_number: 0 });
  for await (const candidate of page) {
    const payment = object(candidate);
    if (payment) {
      const createdAt = safeDate(payment.created_at);
      // List responses omit business ownership, refunds and disputes. Retrieve
      // current-period details before using them as evidence of paid access.
      if (createdAt && createdAt.getTime() >= periodStart.getTime() - 60_000 && createdAt < periodEnd) {
        const id = text(payment.payment_id);
        const detail = id ? object(await provider.payments.retrieve(id)) : null;
        if (!detail || detail.payment_id !== id) throw new Error("payment_response_invalid");
        payments.push(detail);
      } else payments.push(payment);
    }
    if (payments.length >= 300) return { payments, truncated: true };
  }
  payments.sort((a, b) => (safeDate(b.created_at)?.getTime() ?? 0) - (safeDate(a.created_at)?.getTime() ?? 0));
  return { payments, truncated: false };
}

/** Fetches Dodo's current state, validates ownership and product facts, then fences the DB update by event time. */
export async function reconcileBillingEvent({
  event,
  provider,
  config,
  pool = getDatabasePool(),
  now = new Date(),
}: {
  event: {
    event_type: string;
    provider_event_at: Date;
    resource_type: string;
    resource_id: string | null;
    subscription_id: string | null;
  };
  provider: BillingReconciliationProvider;
  config: BillingConfig;
  pool?: Pool;
  now?: Date;
}): Promise<void> {
  const eventAt = safeDate(event.provider_event_at);
  if (!eventAt) throw new PermanentBillingEventError("event_timestamp_invalid");
  if (await reconcilePurchasedCredits(event, provider, config, pool)) return;
  const subscriptionId = await resolveSubscriptionId(event, provider);
  if (!subscriptionId) {
    if (event.event_type.startsWith("payment.") || event.event_type.startsWith("refund.") || event.event_type.startsWith("dispute.")) return;
    throw new PermanentBillingEventError("subscription_reference_missing");
  }

  const subscription = object(await provider.subscriptions.retrieve(subscriptionId));
  if (!subscription || subscription.subscription_id !== subscriptionId) throw new PermanentBillingEventError("subscription_response_invalid");
  const plan = intervalPlan(subscription, config);
  const customer = object(subscription.customer);
  const customerId = text(customer?.customer_id);
  const previousBillingDate = safeDate(subscription.previous_billing_date);
  const nextBillingDate = safeDate(subscription.next_billing_date);
  const status = text(subscription.status);
  if (
    !plan || !customerId || !previousBillingDate || !nextBillingDate || !status ||
    subscription.currency !== "USD" || subscription.quantity !== 1 || subscription.trial_period_days !== 0 ||
    subscription.on_demand === true || subscription.subscription_period_count !== PREMIUM_SUBSCRIPTION_TERM.count ||
    subscription.subscription_period_interval !== PREMIUM_SUBSCRIPTION_TERM.interval
  ) {
    throw new PermanentBillingEventError("subscription_contract_mismatch");
  }
  if (!new Set(["pending", "active", "past_due", "on_hold", "paused", "cancelled", "failed", "expired"]).has(status)) {
    throw new PermanentBillingEventError("subscription_status_unknown");
  }

  const providerCustomer = object(await provider.customers.retrieve(customerId));
  if (!providerCustomer || providerCustomer.business_id !== config.businessId) throw new PermanentBillingEventError("customer_business_mismatch");
  const customerMapping = await pool.query<{ user_id: string; billing_cycle_anchor_at: Date | null }>(
    `SELECT user_id, billing_cycle_anchor_at FROM billing_customers
      WHERE customer_id = $1 AND creation_state = 'ready'`,
    [customerId],
  );
  const mapping = customerMapping.rows[0];
  if (!mapping) throw new PermanentBillingEventError("customer_not_mapped");
  const legacy = subscription.product_id === config.legacyMonthlyProductId || subscription.product_id === config.legacyYearlyProductId;
  if (!(legacy && subscription.recurring_pre_tax_amount === (plan === "monthly" ? 199 : 1999)) && !isApprovedSubscriptionPrice(subscription, plan, mapping.user_id, config.ownerTestDiscount)) {
    throw new PermanentBillingEventError("subscription_contract_mismatch");
  }
  const customerMetadata = object(providerCustomer.metadata);
  if (customerMetadata?.iloveimg_user_id !== mapping.user_id) throw new PermanentBillingEventError("customer_owner_mismatch");

  const listed = await listSubscriptionPayments(provider, subscriptionId, previousBillingDate, nextBillingDate);
  const relatedPayments = listed.payments.filter((payment) =>
    payment.business_id === config.businessId &&
    payment.currency === "USD" &&
    payment.is_multi_subscription !== true &&
    (payment.subscription_id === subscriptionId || (Array.isArray(payment.subscription_ids) && payment.subscription_ids.includes(subscriptionId)))
  );
  const settledPayments = relatedPayments.filter((payment) => payment.status === "succeeded");
  const currentSettled = settledPayments.find((payment) => {
    const createdAt = safeDate(payment.created_at);
    return createdAt && createdAt.getTime() >= previousBillingDate.getTime() - 60_000 && createdAt < nextBillingDate;
  });
  const providerCreatedAt = safeDate(subscription.created_at);
  if (!providerCreatedAt) throw new PermanentBillingEventError("subscription_created_at_invalid");

  await billingTransaction(pool, async (client) => {
    const existing = await client.query<{
      last_confirmed_paid_from: Date | null;
      last_confirmed_paid_through: Date | null;
      provider_updated_at: Date | null;
    }>("SELECT last_confirmed_paid_from, last_confirmed_paid_through, provider_updated_at FROM billing_subscriptions WHERE provider_subscription_id = $1 FOR UPDATE", [subscriptionId]);
    const previous = existing.rows[0];
    const existingEventAt = previous?.provider_updated_at ? new Date(previous.provider_updated_at) : null;
    if (existingEventAt && eventAt <= existingEventAt) return;

    let paidFrom = previous?.last_confirmed_paid_from ?? null;
    let paidThrough = previous?.last_confirmed_paid_through ?? null;
    let sourcePaymentId: string | null = null;
    if (currentSettled) {
      paidFrom = previousBillingDate;
      paidThrough = nextBillingDate;
      sourcePaymentId = text(currentSettled.payment_id);
    } else if (status === "active" && !previous?.last_confirmed_paid_through) {
      // An active status without a settled payment can be a trial or provider race.
      // Retry the inbox event; never infer paid access from a subscription status alone.
      throw new Error("subscription_payment_not_confirmed");
    }

    const cancelAtPeriodEnd = subscription.cancel_at_next_billing_date === true;
    let cancellationEffectiveAt = cancelAtPeriodEnd ? nextBillingDate : null;
    let accessBlockReason: string | null = null;
    if (status === "cancelled" && !cancelAtPeriodEnd) {
      cancellationEffectiveAt = safeDate(subscription.cancelled_at) ?? now;
      accessBlockReason = "immediate_cancellation";
    }
    if (listed.truncated) accessBlockReason = "provider_payment_history_limit";
    else {
      const currentPeriodStart = previousBillingDate.getTime();
      const currentPeriodEnd = nextBillingDate.getTime();
      const periodPayments = relatedPayments.filter((payment) => {
        const createdAt = safeDate(payment.created_at)?.getTime();
        return createdAt !== undefined && createdAt >= currentPeriodStart - 60_000 && createdAt < currentPeriodEnd;
      });
      const fullRefund = periodPayments.find((payment) => payment.refund_status === "full");
      if (fullRefund) accessBlockReason = `full_refund:${String(fullRefund.payment_id).slice(0, 128)}`;
      const disputePayments = periodPayments.filter((payment) => Array.isArray(payment.disputes) && payment.disputes.length > 0);
      for (const payment of disputePayments) {
        const disputes = payment.disputes as unknown[];
        const unresolved = disputes.map(object).find((dispute) =>
          dispute && !["dispute_won", "dispute_cancelled"].includes(String(dispute.dispute_status))
        );
        if (unresolved) {
          accessBlockReason = `dispute:${String(unresolved.dispute_id ?? "unknown").slice(0, 128)}`;
          break;
        }
      }
    }

    const latestPaymentId = sourcePaymentId ?? text(settledPayments[0]?.payment_id) ?? text(relatedPayments[0]?.payment_id) ?? null;
    await client.query(
    `INSERT INTO billing_subscriptions (
       provider_subscription_id, user_id, customer_id, product_id, plan, currency, provider_status,
       last_confirmed_paid_from, last_confirmed_paid_through, cancel_at_period_end,
       cancellation_effective_at, access_block_reason, source_payment_id, last_verified_at, provider_updated_at
     ) VALUES ($1, $2, $3, $4, $5, 'USD', $6, $7, $8, $9, $10, $11, $12, $13, $14)
     ON CONFLICT (provider_subscription_id) DO UPDATE SET
       user_id = EXCLUDED.user_id,
       customer_id = EXCLUDED.customer_id,
       product_id = EXCLUDED.product_id,
       plan = EXCLUDED.plan,
       currency = EXCLUDED.currency,
       provider_status = EXCLUDED.provider_status,
       last_confirmed_paid_from = EXCLUDED.last_confirmed_paid_from,
       last_confirmed_paid_through = EXCLUDED.last_confirmed_paid_through,
       cancel_at_period_end = EXCLUDED.cancel_at_period_end,
       cancellation_effective_at = EXCLUDED.cancellation_effective_at,
       access_block_reason = EXCLUDED.access_block_reason,
       source_payment_id = EXCLUDED.source_payment_id,
       last_verified_at = EXCLUDED.last_verified_at,
       provider_updated_at = EXCLUDED.provider_updated_at,
       updated_at = now()
     WHERE billing_subscriptions.provider_updated_at IS NULL OR billing_subscriptions.provider_updated_at < EXCLUDED.provider_updated_at`,
    [
      subscriptionId,
      mapping.user_id,
      customerId,
      String(subscription.product_id),
      plan,
      status,
      paidFrom,
      paidThrough,
      cancelAtPeriodEnd,
      cancellationEffectiveAt,
      accessBlockReason,
      latestPaymentId,
      now,
      eventAt,
    ],
    );

    await client.query(`UPDATE billing_subscriptions SET monthly_credit_allowance=$2,recurring_amount_cents=$3 WHERE provider_subscription_id=$1`,
      [subscriptionId,PREMIUM_MONTHLY_CREDITS,subscription.recurring_pre_tax_amount]);

    if (currentSettled && !mapping.billing_cycle_anchor_at) {
      await client.query(
      `UPDATE billing_customers SET billing_cycle_anchor_at = $2, updated_at = now()
        WHERE user_id = $1 AND billing_cycle_anchor_at IS NULL`,
        [mapping.user_id, previousBillingDate],
      );
    }
    const attemptStatus = currentSettled ? "confirmed" : !paidThrough && ["failed", "expired"].includes(status) ? "failed" : null;
    if (!attemptStatus) return;
    const metadataAttemptId = text(object(subscription.metadata)?.iloveimg_attempt_id);
    const matchingAttempt = metadataAttemptId ? await client.query<{ id: string }>(
    `UPDATE checkout_attempts
        SET status = $5, lease_token = NULL, lease_until = NULL, updated_at = now()
      WHERE id = $1 AND user_id = $2 AND status IN ('pending', 'unknown', 'confirmed', 'failed')
        AND plan = $3 AND created_at <= $4
      RETURNING id`,
      [metadataAttemptId, mapping.user_id, plan, providerCreatedAt, attemptStatus],
    ) : { rowCount: 0 };
    if (!matchingAttempt.rowCount) {
      await client.query(
      `UPDATE checkout_attempts
          SET status = $4, lease_token = NULL, lease_until = NULL, updated_at = now()
        WHERE id = (
          SELECT id FROM checkout_attempts
           WHERE user_id = $1 AND plan = $2 AND status IN ('pending', 'unknown')
             AND created_at <= $3
           ORDER BY created_at DESC LIMIT 1
        )`,
        [mapping.user_id, plan, providerCreatedAt, attemptStatus],
      );
    }
  });
}
