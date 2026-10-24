import { createHash, randomUUID } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import type DodoPayments from "dodopayments";
import { getDatabasePool, runInTransaction } from "./db.ts";
import { createDodoClient } from "./dodo-client.ts";
import { getAccessSnapshot } from "./entitlements.ts";
import { reconcileBillingEvent } from "./billing-events.ts";
import { CREDIT_PACKS, isCreditPack, type CheckoutOffer, LIVE_SUBSCRIPTION_PRODUCT_IDS, PREMIUM_PLANS, PREMIUM_SUBSCRIPTION_TERM } from "../../lib/premium-pricing.ts";

import { readOwnerTestDiscount, ownerDiscountForCheckout, type OwnerTestDiscount } from "./owner-test-discount.ts";

const PROVIDER_SESSION_TTL_MS = 24 * 60 * 60 * 1_000;
const LEASE_MS = 30_000;
const CHECKOUT_VERIFICATION_COOLDOWN_MS = 30_000;
const MAX_CHECKOUT_VERIFICATIONS = 10;

export class BillingError extends Error {
  readonly status: number;
  readonly code: string;
  readonly retryAfterSeconds?: number;

  constructor(
    status: number,
    code: string,
    message: string,
    retryAfterSeconds?: number,
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
    this.name = "BillingError";
  }
}

export interface BillingUser {
  id: string;
  email: string;
  name: string;
  emailVerified: boolean;
}

export interface BillingConfig {
  businessId: string;
  environment: "test_mode" | "live_mode";
  starterProductId?: string;
  maxProductId?: string;
  legacyMonthlyProductId?: string;
  legacyYearlyProductId?: string;
  monthlyProductId: string;
  yearlyProductId: string;
  siteOrigin: string;
  checkoutEnabled: boolean;
  checkoutAccountAllowlist: string[];
  ownerTestDiscount?: OwnerTestDiscount;
}

export type BillingProvider = Pick<DodoPayments, "products" | "customers" | "checkoutSessions" | "subscriptions" | "payments" | "refunds" | "disputes" | "webhooks">;

export function parsePremiumCheckoutAccountAllowlist(value: string | undefined): string[] {
  return [...new Set((value ?? "").split(",").map((accountId) => accountId.trim()).filter(Boolean))];
}

export function isPremiumCheckoutAllowedForUser(
  user: Pick<BillingUser, "id" | "emailVerified"> | null,
  config: Pick<BillingConfig, "checkoutEnabled" | "checkoutAccountAllowlist">,
): boolean {
  if (!config.checkoutEnabled || !user?.emailVerified) return false;
  return config.checkoutAccountAllowlist.includes("*") || config.checkoutAccountAllowlist.includes(user.id);
}

function readBillingConfig(env: Record<string, string | undefined>): BillingConfig {
  const environment = env.DODO_PAYMENTS_ENVIRONMENT;
  const siteOrigin = env.PREMIUM_SITE_ORIGIN ?? env.BETTER_AUTH_URL;
  if (!siteOrigin || !env.DODO_BUSINESS_ID || !env.DODO_PREMIUM_MONTHLY_PRODUCT_ID || !env.DODO_PREMIUM_YEARLY_PRODUCT_ID ||
    (environment !== "test_mode" && environment !== "live_mode")) {
    throw new BillingError(503, "billing_unavailable", "Billing is temporarily unavailable.");
  }
  let origin: string;
  try {
    const url = new URL(siteOrigin);
    if ((url.protocol !== "https:" && url.protocol !== "http:") || url.pathname !== "/" || url.search || url.hash || url.username || url.password) throw new Error();
    origin = url.origin;
  } catch {
    throw new BillingError(503, "billing_unavailable", "Billing is temporarily unavailable.");
  }
  if (environment === "live_mode" &&
      (env.DODO_PREMIUM_MONTHLY_PRODUCT_ID !== LIVE_SUBSCRIPTION_PRODUCT_IDS.monthly ||
       env.DODO_PREMIUM_YEARLY_PRODUCT_ID !== LIVE_SUBSCRIPTION_PRODUCT_IDS.yearly)) {
    throw new BillingError(503, "billing_contract_configuration_mismatch", "The existing Premium contracts must be preserved.");
  }
  if (environment === "test_mode" && [env.DODO_PREMIUM_MONTHLY_PRODUCT_ID, env.DODO_PREMIUM_YEARLY_PRODUCT_ID,
      env.DODO_LEGACY_MONTHLY_PRODUCT_ID, env.DODO_LEGACY_YEARLY_PRODUCT_ID, env.DODO_STARTER_PRODUCT_ID, env.DODO_MAX_PRODUCT_ID]
      .some(id => id === LIVE_SUBSCRIPTION_PRODUCT_IDS.monthly || id === LIVE_SUBSCRIPTION_PRODUCT_IDS.yearly)) {
    throw new BillingError(503, "billing_environment_mismatch", "Staging must use separate test products.");
  }
  return {
    ownerTestDiscount: readOwnerTestDiscount(env.PREMIUM_OWNER_TEST_DISCOUNT),
    businessId: env.DODO_BUSINESS_ID,
    environment,
    starterProductId: env.DODO_STARTER_PRODUCT_ID,
    maxProductId: env.DODO_MAX_PRODUCT_ID,
    legacyMonthlyProductId: env.DODO_LEGACY_MONTHLY_PRODUCT_ID,
    legacyYearlyProductId: env.DODO_LEGACY_YEARLY_PRODUCT_ID,
    monthlyProductId: env.DODO_PREMIUM_MONTHLY_PRODUCT_ID,
    yearlyProductId: env.DODO_PREMIUM_YEARLY_PRODUCT_ID,
    siteOrigin: origin,
    checkoutEnabled: env.PREMIUM_CHECKOUT_ENABLED === "true",
    checkoutAccountAllowlist: parsePremiumCheckoutAccountAllowlist(env.PREMIUM_CHECKOUT_ACCOUNT_ALLOWLIST),
  };
}

export function getPremiumBillingConfig(env: Record<string, string | undefined> = process.env): BillingConfig {
  return readBillingConfig(env);
}

function bodyHash(plan: string): string {
  return createHash("sha256").update(JSON.stringify({ plan })).digest("hex");
}

function validIdempotencyKey(value: string | undefined): value is string {
  return Boolean(value && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value));
}

function providerStatusCode(error: unknown): number | undefined {
  if (error && typeof error === "object" && "status" in error && typeof error.status === "number") return error.status;
  return undefined;
}

function checkoutHostAllowed(value: unknown, environment: BillingConfig["environment"]): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === (environment === "test_mode" ? "test.checkout.dodopayments.com" : "checkout.dodopayments.com");
  } catch {
    return false;
  }
}

function portalLinkAllowed(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && (url.hostname === "dodopayments.com" || url.hostname.endsWith(".dodopayments.com"));
  } catch {
    return false;
  }
}

function recurringPrice(product: unknown): Record<string, unknown> | null {
  if (!product || typeof product !== "object") return null;
  const record = product as Record<string, unknown>;
  if (record.is_recurring !== true || !record.price || typeof record.price !== "object") return null;
  const price = record.price as Record<string, unknown>;
  return price.type === "recurring_price" ? price : null;
}

export function validatePlanProducts(
  products: Array<{ product: unknown; id: string; plan: "monthly" | "yearly" }>,
  businessId: string,
): void {
  const expected = {
    monthly: { price: PREMIUM_PLANS.monthly.amountCents, interval: "Month" },
    yearly: { price: PREMIUM_PLANS.yearly.amountCents, interval: "Year" },
  } as const;
  for (const item of products) {
    const raw = item.product && typeof item.product === "object" ? item.product as Record<string, unknown> : {};
    const price = recurringPrice(item.product);
    const target = expected[item.plan];
    if (
      raw.product_id !== item.id || raw.business_id !== businessId || !price ||
      price.currency !== "USD" || price.price !== target.price ||
      price.payment_frequency_count !== 1 || price.payment_frequency_interval !== target.interval ||
      price.subscription_period_count !== PREMIUM_SUBSCRIPTION_TERM.count || price.subscription_period_interval !== PREMIUM_SUBSCRIPTION_TERM.interval ||
      (typeof price.discount === "number" && price.discount !== 0) ||
      (typeof price.discount_bps === "number" && price.discount_bps !== 0) ||
      price.purchasing_power_parity === true || price.tax_inclusive === true ||
      (typeof price.trial_period_days === "number" && price.trial_period_days !== 0)
    ) {
      throw new BillingError(503, "billing_products_unavailable", "The approved Premium plans are temporarily unavailable.");
    }
  }
}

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

interface AttemptClaim {
  id: string;
  leaseToken: string;
  customerId: string | null;
  needsCustomer: boolean;
  state: "claimed" | "pending" | "unknown" | "in_progress";
  url?: string;
}

export function createBillingService({
  provider,
  config,
  pool = getDatabasePool(),
}: {
  provider: BillingProvider;
  config: BillingConfig;
  pool?: Pool;
}) {
  let productReadiness: Promise<void> | null = null;

  const ensureProductsReady = () => {
    if (!productReadiness) {
      productReadiness = Promise.all([
        provider.products.retrieve(config.monthlyProductId),
        provider.products.retrieve(config.yearlyProductId),
      ]).then(([monthly, yearly]) => {
        validatePlanProducts([
          { product: monthly, id: config.monthlyProductId, plan: "monthly" },
          { product: yearly, id: config.yearlyProductId, plan: "yearly" },
        ], config.businessId);
      }).catch((error) => {
        productReadiness = null;
        throw error;
      });
    }
    return productReadiness;
  };

  async function claimAttempt(user: BillingUser, plan: CheckoutOffer, idempotencyKey: string): Promise<AttemptClaim> {
    const id = randomUUID();
    const leaseToken = randomUUID();
    const hash = bodyHash(plan);
    return transaction(pool, async (client) => {
      await client.query(
        `INSERT INTO billing_customers (user_id, creation_state)
         VALUES ($1, 'none') ON CONFLICT (user_id) DO NOTHING`,
        [user.id],
      );
      // Serialize this account's idempotency lookup with checkout creation. The
      // row lock makes a concurrent identical request observe the first attempt.
      await client.query("SELECT user_id FROM billing_customers WHERE user_id = $1 FOR UPDATE", [user.id]);
      const existingResult = await client.query<{
        id: string;
        plan: string;
        request_body_hash: string;
        status: AttemptClaim["state"] | "creating" | "failed" | "expired" | "confirmed";
        checkout_url: string | null;
        lease_until: Date | null;
        provider_session_id: string | null;
      }>(
        `SELECT id, plan, request_body_hash, status, checkout_url, lease_until, provider_session_id
           FROM checkout_attempts
          WHERE user_id = $1 AND idempotency_key = $2
          FOR UPDATE`,
        [user.id, idempotencyKey],
      );
      const existing = existingResult.rows[0];
      if (existing) {
        if (existing.plan !== plan || existing.request_body_hash.trim() !== hash) {
          throw new BillingError(409, "idempotency_conflict", "This checkout key was already used with different details.");
        }
        if (existing.status === "pending" && existing.checkout_url && existing.provider_session_id) {
          return { id: existing.id, leaseToken, customerId: null, needsCustomer: false, state: "pending", url: existing.checkout_url };
        }
        if (existing.status === "unknown") return { id: existing.id, leaseToken, customerId: null, needsCustomer: false, state: "unknown" };
        if (existing.status === "creating" && existing.lease_until && new Date(existing.lease_until) > new Date()) {
          return { id: existing.id, leaseToken, customerId: null, needsCustomer: false, state: "in_progress" };
        }
        if (existing.status === "creating") {
          await client.query(
            `UPDATE checkout_attempts SET status = 'unknown', lease_token = NULL, lease_until = NULL,
                    safe_error = 'operation_outcome_unknown', updated_at = now()
              WHERE id = $1 AND status = 'creating'`,
            [existing.id],
          );
          return { id: existing.id, leaseToken, customerId: null, needsCustomer: false, state: "unknown" };
        }
        if (existing.status === "confirmed") throw new BillingError(409, "already_subscribed", "This account already has Premium access.");
        throw new BillingError(409, "checkout_not_reusable", "This checkout attempt cannot be reused. Contact support before trying again.");
      }

      const open = await client.query<{ id: string; status: string }>(
        `SELECT id, status FROM checkout_attempts
          WHERE user_id = $1 AND status IN ('creating', 'pending', 'unknown')
          FOR UPDATE`,
        [user.id],
      );
      if (open.rowCount) throw new BillingError(409, "checkout_already_open", "Finish or recover your existing checkout before starting another.");
      const active = await client.query<{ provider_subscription_id: string }>(
        `SELECT provider_subscription_id FROM billing_subscriptions
          WHERE user_id = $1 AND (
            provider_status IN ('pending', 'active', 'past_due', 'on_hold', 'paused')
            OR (provider_status = 'cancelled' AND (last_confirmed_paid_through IS NULL OR last_confirmed_paid_through > now()))
          )
          LIMIT 1`,
        [user.id],
      );
      if (active.rowCount && !isCreditPack(plan)) throw new BillingError(409, "already_subscribed", "This account already has a subscription. Manage it from your account.");

      const customerResult = await client.query<{ customer_id: string | null; creation_state: string; lease_until: Date | null }>(
        `SELECT customer_id, creation_state, lease_until
           FROM billing_customers WHERE user_id = $1 FOR UPDATE`,
        [user.id],
      );
      const customer = customerResult.rows[0];
      if (customer.creation_state === "unknown") throw new BillingError(409, "customer_reconciliation_required", "Billing setup needs review before another checkout can be created.");
      if (customer.creation_state === "creating") {
        if (customer.lease_until && new Date(customer.lease_until) <= new Date()) {
          await client.query(
            `UPDATE billing_customers SET creation_state = 'unknown', lease_token = NULL, lease_until = NULL,
                    safe_error = 'customer_create_outcome_unknown', updated_at = now() WHERE user_id = $1`,
            [user.id],
          );
          throw new BillingError(409, "customer_reconciliation_required", "Billing setup needs review before another checkout can be created.");
        }
        throw new BillingError(409, "customer_creation_in_progress", "Billing setup is already being prepared. Try again shortly.", 3);
      }
      await client.query(
        `INSERT INTO checkout_attempts (id, user_id, plan, request_body_hash, idempotency_key, status, lease_token, lease_until)
         VALUES ($1, $2, $3, $4, $5, 'creating', $6, now() + ($7::int * interval '1 millisecond'))`,
        [id, user.id, plan, hash, idempotencyKey, leaseToken, LEASE_MS],
      );
      const readyCustomerId = customer.creation_state === "ready" ? customer.customer_id : null;
      if (!readyCustomerId) {
        await client.query(
          `UPDATE billing_customers SET creation_state = 'creating', lease_token = $2,
                  lease_until = now() + ($3::int * interval '1 millisecond'), safe_error = NULL, updated_at = now()
            WHERE user_id = $1`,
          [user.id, leaseToken, LEASE_MS],
        );
      }
      return { id, leaseToken, customerId: readyCustomerId, needsCustomer: !readyCustomerId, state: "claimed" };
    });
  }

  async function createOrReconcileCustomer(user: BillingUser, claim: AttemptClaim): Promise<string> {
    if (claim.customerId) return claim.customerId;
    let customer;
    try {
      const candidates = provider.customers.list({ email: user.email, page_number: 0, page_size: 100 });
      const rows: unknown[] = [];
      for await (const candidate of candidates) {
        rows.push(candidate);
        if (rows.length >= 100) break;
      }
      const matches = rows.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object" &&
        (item as Record<string, unknown>).metadata && typeof (item as Record<string, unknown>).metadata === "object" &&
        ((item as Record<string, unknown>).metadata as Record<string, unknown>).iloveimg_user_id === user.id));
      if (matches.length > 1) {
        await pool.query(
          `UPDATE billing_customers SET creation_state = 'unknown', lease_token = NULL, lease_until = NULL,
                  safe_error = 'multiple_customer_matches', updated_at = now() WHERE user_id = $1`,
          [user.id],
        );
        throw new BillingError(409, "customer_reconciliation_required", "Billing setup needs review before checkout can continue.");
      }
      if (matches.length === 1) customer = matches[0];
      else customer = await provider.customers.create({
        email: user.email,
        name: user.name || user.email,
        metadata: { iloveimg_user_id: user.id, iloveimg_integration: "premium-v1" },
      }, { idempotencyKey: `premium-customer-${user.id}` });
    } catch (error) {
      if (error instanceof BillingError) throw error;
      const status = providerStatusCode(error);
      await pool.query(
        `UPDATE billing_customers
            SET creation_state = $2, lease_token = NULL, lease_until = NULL,
                safe_error = $3, updated_at = now()
          WHERE user_id = $1 AND lease_token = $4`,
        [user.id, status && status >= 400 && status < 500 ? "none" : "unknown",
          status && status >= 400 && status < 500 ? "customer_create_rejected" : "customer_create_outcome_unknown", claim.leaseToken],
      );
      await pool.query(
        `UPDATE checkout_attempts SET status = $2, lease_token = NULL, lease_until = NULL,
                safe_error = $3, updated_at = now() WHERE id = $1 AND lease_token = $4`,
        [claim.id, status && status >= 400 && status < 500 ? "failed" : "unknown",
          status && status >= 400 && status < 500 ? "customer_create_rejected" : "customer_create_outcome_unknown", claim.leaseToken],
      );
      if (status && status >= 400 && status < 500) throw new BillingError(503, "customer_setup_failed", "Billing setup could not be completed. Try again later.");
      throw new BillingError(503, "customer_setup_unknown", "Billing setup needs review before another checkout can be created.");
    }
    const customerId = customer && typeof customer === "object" ? (customer as Record<string, unknown>).customer_id : undefined;
    if (typeof customerId !== "string" || !customerId) {
      await pool.query(
        `UPDATE billing_customers SET creation_state = 'unknown', lease_token = NULL, lease_until = NULL,
                safe_error = 'customer_response_invalid', updated_at = now() WHERE user_id = $1`,
        [user.id],
      );
      throw new BillingError(503, "customer_setup_unknown", "Billing setup needs review before another checkout can be created.");
    }
    const mapped = await pool.query(
      `UPDATE billing_customers SET customer_id = $2, creation_state = 'ready', lease_token = NULL,
              lease_until = NULL, safe_error = NULL, updated_at = now()
        WHERE user_id = $1 AND lease_token = $3`,
      [user.id, customerId, claim.leaseToken],
    );
    if (mapped.rowCount !== 1) {
      await pool.query(
        `UPDATE checkout_attempts SET status = 'unknown', lease_token = NULL, lease_until = NULL,
                safe_error = 'customer_mapping_fence_lost', updated_at = now()
          WHERE id = $1 AND lease_token = $2`,
        [claim.id, claim.leaseToken],
      );
      throw new BillingError(503, "customer_setup_unknown", "Billing setup needs review before another checkout can be created.");
    }
    return customerId;
  }

  async function checkout(user: BillingUser, rawPlan: unknown, idempotencyKey: string | undefined) {
    if (!user.emailVerified) throw new BillingError(403, "email_not_verified", "Verify your email before starting checkout.");
    if (rawPlan !== "monthly" && rawPlan !== "yearly" && rawPlan !== "starter" && rawPlan !== "max") throw new BillingError(400, "invalid_plan", "Choose an approved Premium plan.");
    if (!validIdempotencyKey(idempotencyKey)) throw new BillingError(400, "invalid_idempotency_key", "A UUID Idempotency-Key header is required.");
    if (!config.checkoutEnabled) throw new BillingError(503, "checkout_disabled", "Premium checkout is not available right now.");
    if (!isPremiumCheckoutAllowedForUser(user, config)) throw new BillingError(403, "checkout_account_not_approved", "Premium checkout is not enabled for this account yet.");
    if (isCreditPack(rawPlan)) {
      const id = rawPlan === "starter" ? config.starterProductId : config.maxProductId;
      if (!id) throw new BillingError(503,"billing_products_unavailable","This credit pack is not configured yet.");
      validateCreditProduct(await provider.products.retrieve(id), id, config.businessId, rawPlan);
    } else await ensureProductsReady();
    const claim = await claimAttempt(user, rawPlan, idempotencyKey);
    if (claim.state === "pending" && claim.url) return { checkoutUrl: claim.url, attemptId: claim.id };
    if (claim.state === "unknown") throw new BillingError(409, "checkout_reconciliation_required", "This checkout may have reached the payment provider. Contact support before retrying.");
    if (claim.state === "in_progress") {
      const deadline = Date.now() + 9_000;
      while (Date.now() < deadline) {
        const result = await pool.query<{ status: string; checkout_url: string | null }>(
          "SELECT status, checkout_url FROM checkout_attempts WHERE id = $1 AND user_id = $2",
          [claim.id, user.id],
        );
        const attempt = result.rows[0];
        if (attempt?.status === "pending" && attempt.checkout_url) return { checkoutUrl: attempt.checkout_url, attemptId: claim.id };
        if (attempt?.status === "unknown") throw new BillingError(409, "checkout_reconciliation_required", "This checkout may have reached the payment provider. Contact support before retrying.");
        if (attempt?.status === "failed" || !attempt) throw new BillingError(409, "checkout_not_reusable", "This checkout attempt cannot be reused. Contact support before trying again.");
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
      throw new BillingError(409, "checkout_in_progress", "Checkout is still being prepared. Try this same request again shortly.", 3);
    }

    let customerId: string;
    try {
      customerId = await createOrReconcileCustomer(user, claim);
    } catch (error) {
      throw error;
    }
    const productId = rawPlan === "starter" ? config.starterProductId! : rawPlan === "max" ? config.maxProductId! : rawPlan === "monthly" ? config.monthlyProductId : config.yearlyProductId;
    let session;
    try {
      session = await provider.checkoutSessions.create({
        product_cart: [{ product_id: productId, quantity: 1 }],
        customer: { customer_id: customerId },
        metadata: { iloveimg_user_id: user.id, iloveimg_attempt_id: claim.id },
        ...ownerDiscountForCheckout(config.ownerTestDiscount, user.id, rawPlan),
        billing_currency: "USD",
        ...(!isCreditPack(rawPlan) ? { subscription_data: { trial_period_days: 0 } } : {}),
        return_url: `${config.siteOrigin}/billing/success?attemptId=${claim.id}`,
        cancel_url: `${config.siteOrigin}/pricing?checkout=cancelled`,
        feature_flags: {
          allow_currency_selection: false,
          allow_discount_code: false,
          always_create_new_customer: false,
          allow_customer_editing_email: false,
        },
      }, { idempotencyKey: claim.id });
    } catch (error) {
      const status = providerStatusCode(error);
      const definiteRejection = status !== undefined && status >= 400 && status < 500;
      const targetStatus = definiteRejection ? "failed" : "unknown";
      const errorCode = definiteRejection ? "provider_rejected_checkout" : "provider_checkout_outcome_unknown";
      await pool.query(
        `UPDATE checkout_attempts SET status = $2, lease_token = NULL, lease_until = NULL,
                safe_error = $3, updated_at = now() WHERE id = $1 AND lease_token = $4`,
        [claim.id, targetStatus, errorCode, claim.leaseToken],
      );
      await pool.query(
        `UPDATE billing_customers SET lease_token = NULL, lease_until = NULL,
                safe_error = CASE WHEN creation_state = 'ready' THEN NULL ELSE safe_error END, updated_at = now()
          WHERE user_id = $1 AND lease_token = $2`,
        [user.id, claim.leaseToken],
      );
      if (definiteRejection) throw new BillingError(503, "checkout_rejected", "Checkout could not be started. Try again shortly.");
      throw new BillingError(503, "checkout_outcome_unknown", "Checkout may have reached the payment provider. Contact support before retrying.");
    }

    const sessionId = session?.session_id;
    const checkoutUrl = session?.checkout_url;
    if (typeof sessionId !== "string" || !sessionId || !checkoutHostAllowed(checkoutUrl, config.environment)) {
      await pool.query(
        `UPDATE checkout_attempts SET status = 'unknown', lease_token = NULL, lease_until = NULL,
                safe_error = 'provider_checkout_response_invalid', updated_at = now() WHERE id = $1 AND lease_token = $2`,
        [claim.id, claim.leaseToken],
      );
      throw new BillingError(503, "checkout_outcome_unknown", "Checkout may have reached the payment provider. Contact support before retrying.");
    }
    const saved = await pool.query(
      `UPDATE checkout_attempts
          SET status = 'pending', provider_session_id = $2, checkout_url = $3,
              expires_at = now() + ($4::bigint * interval '1 millisecond'),
              lease_token = NULL, lease_until = NULL, safe_error = NULL, updated_at = now()
        WHERE id = $1 AND lease_token = $5`,
      [claim.id, sessionId, checkoutUrl, PROVIDER_SESSION_TTL_MS, claim.leaseToken],
    );
    if (saved.rowCount !== 1) throw new BillingError(503, "checkout_outcome_unknown", "Checkout may have reached the payment provider. Contact support before retrying.");
    return { checkoutUrl, attemptId: claim.id };
  }

  async function status(userId: string) {
    return getAccessSnapshot(pool, userId);
  }

  async function checkoutStatus(userId: string, rawAttemptId: unknown) {
    if (typeof rawAttemptId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(rawAttemptId)) {
      throw new BillingError(400, "invalid_checkout_attempt", "This checkout reference is invalid.");
    }
    const now = new Date();
    const verification = await transaction(pool, async (client) => {
      const result = await client.query<{
        status: string;
        plan: CheckoutOffer;
        provider_session_id: string | null;
        verification_count: number;
        last_verification_requested_at: Date | null;
      }>(
        `SELECT status, plan, provider_session_id, verification_count, last_verification_requested_at
           FROM checkout_attempts WHERE id = $1 AND user_id = $2 FOR UPDATE`,
        [rawAttemptId, userId],
      );
      const attempt = result.rows[0];
      if (!attempt) throw new BillingError(404, "checkout_not_found", "This checkout could not be found for your account.");
      if (attempt.status === "confirmed") return { state: "confirmed" as const };
      if (attempt.status === "unknown") return { state: "reconciliation_required" as const };
      if (attempt.status === "expired" || attempt.status === "failed") return { state: "expired" as const };
      if (attempt.status !== "pending" || !attempt.provider_session_id) return { state: "pending" as const };
      if (attempt.verification_count >= MAX_CHECKOUT_VERIFICATIONS) return { state: "reconciliation_required" as const };
      if (attempt.last_verification_requested_at) {
        const nextCheckAt = new Date(attempt.last_verification_requested_at).getTime() + CHECKOUT_VERIFICATION_COOLDOWN_MS;
        if (nextCheckAt > now.getTime()) {
          return { state: "pending" as const, retryAfterSeconds: Math.ceil((nextCheckAt - now.getTime()) / 1_000) };
        }
      }
      await client.query(
        `UPDATE checkout_attempts
            SET verification_count = verification_count + 1, last_verification_requested_at = $2, updated_at = now()
          WHERE id = $1 AND user_id = $3 AND status = 'pending'`,
        [rawAttemptId, now, userId],
      );
      return { state: "checking" as const, plan: attempt.plan, sessionId: attempt.provider_session_id };
    });
    if (verification.state !== "checking") return { attemptId: rawAttemptId, ...verification };

    try {
      const session = await provider.checkoutSessions.retrieve(verification.sessionId);
      if (session.id !== verification.sessionId) throw new BillingError(503, "checkout_verification_unavailable", "Checkout status is temporarily unavailable.");
      if (session.payment_status !== "succeeded" || !session.payment_id) {
        return { attemptId: rawAttemptId, state: "pending" as const, retryAfterSeconds: CHECKOUT_VERIFICATION_COOLDOWN_MS / 1_000 };
      }
      const payment = await provider.payments.retrieve(session.payment_id);
      if (
        payment.payment_id !== session.payment_id || payment.status !== "succeeded" || payment.currency !== "USD" ||
        payment.is_multi_subscription === true ||
        (payment.checkout_session_id && payment.checkout_session_id !== verification.sessionId)
      ) {
        return { attemptId: rawAttemptId, state: "reconciliation_required" as const };
      }
      const subscriptionId = typeof payment.subscription_id === "string"
        ? payment.subscription_id
        : Array.isArray(payment.subscription_ids) && payment.subscription_ids.length === 1
          ? payment.subscription_ids[0]
          : null;
      if (isCreditPack(verification.plan)) {
        await reconcileBillingEvent({event: {event_type: "payment.manual_reconcile", provider_event_at: new Date(), resource_type:"payment",resource_id:session.payment_id,subscription_id:null},provider,config,pool});
        const saved = await pool.query<{ status: string }>("SELECT status FROM checkout_attempts WHERE id=$1 AND user_id=$2",[rawAttemptId,userId]);
        return {attemptId:rawAttemptId,state:saved.rows[0]?.status === "confirmed" ? "confirmed" as const : "pending" as const};
      }
      if (!subscriptionId) return { attemptId: rawAttemptId, state: "reconciliation_required" as const };
      const mapping = await pool.query<{ customer_id: string | null }>(
        "SELECT customer_id FROM billing_customers WHERE user_id = $1 AND creation_state = 'ready'",
        [userId],
      );
      const customerId = mapping.rows[0]?.customer_id;
      const paymentCustomerId = payment.customer?.customer_id;
      if (!customerId || (paymentCustomerId && paymentCustomerId !== customerId)) {
        return { attemptId: rawAttemptId, state: "reconciliation_required" as const };
      }
      const subscription = await provider.subscriptions.retrieve(subscriptionId);
      const expectedProductId = verification.plan === "monthly" ? config.monthlyProductId : config.yearlyProductId;
      const subscriptionCustomer = subscription.customer && typeof subscription.customer === "object"
        ? subscription.customer.customer_id
        : null;
      if (
        subscription.subscription_id !== subscriptionId ||
        subscription.product_id !== expectedProductId ||
        subscriptionCustomer !== customerId ||
        subscription.metadata?.iloveimg_user_id !== userId ||
        subscription.metadata?.iloveimg_attempt_id !== rawAttemptId
      ) {
        return { attemptId: rawAttemptId, state: "reconciliation_required" as const };
      }
      await reconcileBillingEvent({
        event: {
          event_type: "checkout.manual_reconcile",
          provider_event_at: new Date(),
          resource_type: "subscription",
          resource_id: subscriptionId,
          subscription_id: subscriptionId,
        },
        provider,
        config,
        pool,
      });
      const saved = await pool.query<{ status: string }>("SELECT status FROM checkout_attempts WHERE id = $1 AND user_id = $2", [rawAttemptId, userId]);
      return {
        attemptId: rawAttemptId,
        state: saved.rows[0]?.status === "confirmed" ? "confirmed" as const : "pending" as const,
        ...(saved.rows[0]?.status === "confirmed" ? {} : { retryAfterSeconds: CHECKOUT_VERIFICATION_COOLDOWN_MS / 1_000 }),
      };
    } catch (error) {
      if (error instanceof BillingError) throw error;
      throw new BillingError(503, "checkout_verification_unavailable", "Checkout status is temporarily unavailable.");
    }
  }

  async function portal(user: BillingUser) {
    const mapping = await pool.query<{ customer_id: string | null; creation_state: string }>(
      "SELECT customer_id, creation_state FROM billing_customers WHERE user_id = $1",
      [user.id],
    );
    const row = mapping.rows[0];
    if (!row?.customer_id || row.creation_state !== "ready") throw new BillingError(409, "billing_customer_unavailable", "A billing portal is not available for this account yet.");
    let session;
    try {
      session = await provider.customers.customerPortal.create(row.customer_id, { return_url: `${config.siteOrigin}/account` });
    } catch {
      throw new BillingError(503, "billing_portal_unavailable", "The billing portal is temporarily unavailable. Try again shortly.");
    }
    const portalUrl = session?.link;
    if (!portalLinkAllowed(portalUrl)) throw new BillingError(503, "billing_portal_unavailable", "The billing portal is temporarily unavailable. Try again shortly.");
    return { portalUrl };
  }

  return { checkout, status, checkoutStatus, portal, ensureProductsReady };
}

let testProvider: BillingProvider | undefined;
let cachedService: ReturnType<typeof createBillingService> | undefined;

export function setBillingProviderForTests(provider: BillingProvider | undefined): void {
  if (process.env.NODE_ENV !== "test" || process.env.PREMIUM_TEST_MODE !== "1") {
    throw new Error("Billing provider override is test-only.");
  }
  testProvider = provider;
  cachedService = undefined;
}

export function getBillingService() {
  if (cachedService) return cachedService;
  const config = readBillingConfig(process.env);
  const provider = testProvider ?? createDodoClient(process.env) as BillingProvider;
  cachedService = createBillingService({ provider, config });
  return cachedService;
}

export function getBillingProviderForWebhook(): BillingProvider {
  return testProvider ?? createDodoClient(process.env, { requireWebhookKey: true }) as BillingProvider;
}

export async function withBillingTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  return runInTransaction(work);
}

export function validateCreditProduct(product: unknown, id: string, businessId: string, offer: keyof typeof CREDIT_PACKS) {
  const raw = product as Record<string, unknown> | null;
  const price = raw?.price as Record<string, unknown> | undefined;
  if (!raw || raw.product_id !== id || raw.business_id !== businessId || raw.is_recurring !== false ||
      price?.type !== "one_time_price" || price.currency !== "USD" || price.price !== CREDIT_PACKS[offer].amountCents ||
      price.pay_what_you_want === true || price.purchasing_power_parity === true || price.tax_inclusive === true ||
      (typeof price.discount_bps === "number" && price.discount_bps !== 0) ||
      (typeof price.discount === "number" && price.discount !== 0)) {
    throw new BillingError(503,"billing_products_unavailable","The approved credit packs are temporarily unavailable.");
  }
}
