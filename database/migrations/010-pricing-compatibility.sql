-- Append-only: 008/009 have already been applied to staging. Never rewrite them.
-- Preserve all existing consumption/reservations and historical period rows.
UPDATE billing_subscriptions SET monthly_credit_allowance = 200
WHERE monthly_credit_allowance < 200;
UPDATE entitlement_periods SET quota = GREATEST(quota, 200)
WHERE period_end > now() AND quota < 200;

-- One unified-wallet debit per AI source job, including render variants/retries.
-- Legacy jobs already paid at job completion must never be charged again for HD.
ALTER TABLE image_jobs ADD COLUMN credit_consumed boolean NOT NULL DEFAULT false;
UPDATE image_jobs j SET credit_consumed = true
WHERE EXISTS (SELECT 1 FROM usage_reservations u WHERE u.job_id=j.id AND u.state='consumed')
   OR EXISTS (SELECT 1 FROM ai_credit_reservations c JOIN image_renders r ON r.id=c.render_id
              WHERE r.job_id=j.id AND c.state='consumed');

-- Durable purchase receipt: refund/dispute handling must outlive checkout cleanup.
ALTER TABLE purchased_credit_grants ADD COLUMN customer_id text;
ALTER TABLE purchased_credit_grants ADD COLUMN checkout_session_id text;
ALTER TABLE purchased_credit_grants ADD COLUMN checkout_attempt_id uuid;
-- Existing grants are hydrated on the next verified reconciliation using their exact
-- provider payment/session metadata; no inferred matching by email, amount or time.
