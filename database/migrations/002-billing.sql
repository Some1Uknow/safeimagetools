CREATE TABLE billing_customers (
  user_id text PRIMARY KEY REFERENCES "user" (id) ON DELETE CASCADE,
  customer_id text UNIQUE,
  creation_state text NOT NULL DEFAULT 'none'
    CHECK (creation_state IN ('none', 'creating', 'ready', 'unknown')),
  lease_token uuid,
  lease_until timestamptz,
  safe_error text,
  billing_cycle_anchor_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((creation_state = 'ready') = (customer_id IS NOT NULL)),
  CHECK ((lease_token IS NULL) = (lease_until IS NULL))
);

CREATE TABLE checkout_attempts (
  id uuid PRIMARY KEY,
  user_id text NOT NULL REFERENCES "user" (id) ON DELETE CASCADE,
  plan text NOT NULL CHECK (plan IN ('monthly', 'yearly')),
  request_body_hash char(64) NOT NULL,
  idempotency_key uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('creating', 'pending', 'confirmed', 'failed', 'unknown', 'expired')),
  provider_session_id text UNIQUE,
  checkout_url text,
  expires_at timestamptz,
  lease_token uuid,
  lease_until timestamptz,
  safe_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, idempotency_key),
  CHECK ((lease_token IS NULL) = (lease_until IS NULL)),
  CHECK (status <> 'pending' OR (provider_session_id IS NOT NULL AND checkout_url IS NOT NULL))
);

CREATE UNIQUE INDEX checkout_attempts_one_unresolved_per_user_idx
  ON checkout_attempts (user_id)
  WHERE status IN ('creating', 'pending', 'unknown');
CREATE INDEX checkout_attempts_expiry_idx
  ON checkout_attempts (expires_at, id)
  WHERE status = 'pending';

CREATE TABLE billing_subscriptions (
  provider_subscription_id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES "user" (id) ON DELETE RESTRICT,
  customer_id text NOT NULL REFERENCES billing_customers (customer_id) ON DELETE RESTRICT,
  product_id text NOT NULL,
  plan text NOT NULL CHECK (plan IN ('monthly', 'yearly')),
  currency char(3) NOT NULL CHECK (currency = 'USD'),
  provider_status text NOT NULL CHECK (provider_status IN ('pending', 'active', 'past_due', 'on_hold', 'paused', 'cancelled', 'failed', 'expired')),
  last_confirmed_paid_from timestamptz,
  last_confirmed_paid_through timestamptz,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  cancellation_effective_at timestamptz,
  access_block_reason text,
  source_payment_id text,
  last_verified_at timestamptz NOT NULL,
  provider_updated_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (last_confirmed_paid_from IS NULL OR last_confirmed_paid_through IS NULL OR last_confirmed_paid_from < last_confirmed_paid_through)
);

CREATE UNIQUE INDEX billing_subscriptions_one_unresolved_user_idx
  ON billing_subscriptions (user_id)
  WHERE provider_status IN ('pending', 'active', 'past_due', 'on_hold', 'paused', 'cancelled');
CREATE INDEX billing_subscriptions_reconcile_idx
  ON billing_subscriptions (last_verified_at, provider_subscription_id);
CREATE INDEX billing_subscriptions_customer_idx
  ON billing_subscriptions (customer_id, provider_subscription_id);

CREATE TABLE billing_webhook_dedupes (
  webhook_id text PRIMARY KEY,
  expires_at timestamptz NOT NULL
);

CREATE INDEX billing_webhook_dedupes_expiry_idx
  ON billing_webhook_dedupes (expires_at, webhook_id);

CREATE TABLE billing_events (
  webhook_id text PRIMARY KEY,
  business_id text NOT NULL,
  event_type text NOT NULL,
  provider_event_at timestamptz,
  resource_type text NOT NULL CHECK (resource_type IN ('subscription', 'payment', 'refund', 'dispute', 'unknown')),
  resource_id text,
  subscription_id text,
  received_at timestamptz NOT NULL DEFAULT now(),
  due_at timestamptz NOT NULL DEFAULT now(),
  state text NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'processing', 'done', 'dead')),
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  lease_token uuid,
  lease_until timestamptz,
  last_error_code text,
  completed_at timestamptz,
  CHECK ((lease_token IS NULL) = (lease_until IS NULL))
);

CREATE INDEX billing_events_due_idx
  ON billing_events (state, due_at, received_at)
  WHERE state IN ('pending', 'processing');
CREATE INDEX billing_events_subscription_idx
  ON billing_events (subscription_id, received_at DESC)
  WHERE subscription_id IS NOT NULL;
CREATE INDEX billing_events_retention_idx
  ON billing_events (completed_at, webhook_id)
  WHERE state = 'done';

CREATE TABLE entitlement_periods (
  user_id text NOT NULL REFERENCES "user" (id) ON DELETE RESTRICT,
  period_index integer NOT NULL CHECK (period_index >= 0),
  period_start timestamptz NOT NULL,
  period_end timestamptz NOT NULL,
  quota integer NOT NULL DEFAULT 200 CHECK (quota = 200),
  consumed integer NOT NULL DEFAULT 0 CHECK (consumed >= 0),
  reserved integer NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, period_index),
  CHECK (period_start < period_end),
  CHECK (consumed + reserved <= quota)
);

CREATE INDEX entitlement_periods_end_idx
  ON entitlement_periods (period_end, user_id);

CREATE TABLE service_health (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  parent_heartbeat_at timestamptz NOT NULL,
  image_ready boolean NOT NULL DEFAULT false,
  image_circuit_open boolean NOT NULL DEFAULT false,
  safe_version text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO service_health (singleton, parent_heartbeat_at, image_ready, image_circuit_open, safe_version)
VALUES (true, now(), false, false, 'premium-parent-v1')
ON CONFLICT (singleton) DO NOTHING;
