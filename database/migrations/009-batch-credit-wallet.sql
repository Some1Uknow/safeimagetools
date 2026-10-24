-- Browser-local paid batch operations reserve wallet credits before processing,
-- settle one validated result at a time, and release every unused reservation.
CREATE TABLE batch_credit_operations (
  id uuid PRIMARY KEY,
  user_id text NOT NULL REFERENCES "user"(id) ON DELETE RESTRICT,
  task text NOT NULL CHECK (task IN ('resize', 'compress', 'convert')),
  fingerprint char(64) NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
  request_hash char(64) NOT NULL,
  max_credits integer NOT NULL CHECK (max_credits BETWEEN 1 AND 100),
  reserved_credits integer NOT NULL CHECK (reserved_credits >= 0),
  consumed_credits integer NOT NULL DEFAULT 0 CHECK (consumed_credits >= 0),
  state text NOT NULL DEFAULT 'reserved' CHECK (state IN ('reserved', 'settled', 'expired')),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  settled_at timestamptz,
  UNIQUE (id, user_id),
  CHECK (reserved_credits + consumed_credits <= max_credits)
);

CREATE INDEX batch_credit_operations_expiry_idx
  ON batch_credit_operations (user_id, expires_at, id)
  WHERE state = 'reserved';

CREATE UNIQUE INDEX batch_credit_operations_active_fingerprint_idx
  ON batch_credit_operations (user_id, fingerprint)
  WHERE state = 'reserved';

CREATE TABLE batch_credit_operation_items (
  operation_id uuid NOT NULL,
  user_id text NOT NULL,
  item_id text NOT NULL CHECK (length(item_id) BETWEEN 1 AND 80),
  period_index integer,
  payment_id text,
  state text NOT NULL DEFAULT 'reserved' CHECK (state IN ('reserved', 'consumed', 'released')),
  created_at timestamptz NOT NULL DEFAULT now(),
  settled_at timestamptz,
  PRIMARY KEY (operation_id, item_id),
  FOREIGN KEY (operation_id, user_id) REFERENCES batch_credit_operations(id, user_id) ON DELETE RESTRICT,
  FOREIGN KEY (user_id, period_index) REFERENCES entitlement_periods(user_id, period_index) ON DELETE RESTRICT,
  FOREIGN KEY (payment_id) REFERENCES purchased_credit_grants(payment_id) ON DELETE RESTRICT,
  CHECK ((period_index IS NULL) <> (payment_id IS NULL))
);

CREATE INDEX batch_credit_operation_items_source_idx
  ON batch_credit_operation_items (user_id, period_index, payment_id)
  WHERE state = 'reserved';

ALTER TABLE ai_credit_ledger
  ADD COLUMN batch_operation_id uuid REFERENCES batch_credit_operations(id) ON DELETE RESTRICT,
  ADD COLUMN batch_item_id text,
  ADD CONSTRAINT ai_credit_ledger_batch_item_fk
    FOREIGN KEY (batch_operation_id, batch_item_id)
    REFERENCES batch_credit_operation_items(operation_id, item_id)
    ON DELETE RESTRICT,
  ADD CONSTRAINT ai_credit_ledger_batch_identity_check
    CHECK ((batch_operation_id IS NULL) = (batch_item_id IS NULL));
