-- Keep existing subscription contracts and period balances intact.
ALTER TABLE billing_subscriptions ADD COLUMN monthly_credit_allowance integer NOT NULL DEFAULT 200 CHECK (monthly_credit_allowance > 0);
ALTER TABLE billing_subscriptions ADD COLUMN recurring_amount_cents integer CHECK (recurring_amount_cents >= 0);
ALTER TABLE entitlement_periods DROP CONSTRAINT entitlement_periods_quota_check;
ALTER TABLE entitlement_periods ADD CONSTRAINT entitlement_periods_quota_positive CHECK (quota > 0);
ALTER TABLE checkout_attempts DROP CONSTRAINT checkout_attempts_plan_check;
ALTER TABLE checkout_attempts ADD CONSTRAINT checkout_attempts_offer_check CHECK (plan IN ('monthly','yearly','starter','max'));

-- A payment is a durable grant identity, independent of webhook delivery IDs.
CREATE TABLE purchased_credit_grants (
  payment_id text PRIMARY KEY,
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE RESTRICT,
  product_id text NOT NULL,
  credits integer NOT NULL CHECK (credits > 0),
  consumed integer NOT NULL DEFAULT 0 CHECK (consumed >= 0),
  reserved integer NOT NULL DEFAULT 0 CHECK (reserved >= 0),
  blocked boolean NOT NULL DEFAULT false,
  block_reason text,
  provider_event_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (consumed + reserved <= credits)
);
CREATE INDEX purchased_credit_grants_user_idx ON purchased_credit_grants(user_id, created_at);

-- One reservation per HD result; no debit on previews or signed downloads.
CREATE TABLE ai_credit_reservations (
  render_id uuid PRIMARY KEY REFERENCES image_renders(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE RESTRICT,
  period_index integer,
  payment_id text REFERENCES purchased_credit_grants(payment_id) ON DELETE RESTRICT,
  state text NOT NULL DEFAULT 'reserved' CHECK (state IN ('reserved','consumed','released')),
  created_at timestamptz NOT NULL DEFAULT now(),
  settled_at timestamptz,
  CHECK ((period_index IS NULL) <> (payment_id IS NULL))
);
CREATE TABLE ai_credit_ledger (
  id bigserial PRIMARY KEY,
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE RESTRICT,
  entry_key text NOT NULL UNIQUE,
  kind text NOT NULL CHECK (kind IN ('subscription_refresh','purchase','reserve','consume','release','block','restore')),
  amount integer NOT NULL,
  payment_id text,
  render_id uuid,
  period_index integer,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ai_credit_ledger_user_idx ON ai_credit_ledger(user_id, id);
