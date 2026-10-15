CREATE TABLE image_admission_state (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  pending_count integer NOT NULL DEFAULT 0 CHECK (pending_count >= 0),
  retained_count integer NOT NULL DEFAULT 0 CHECK (retained_count >= 0),
  cost_breach boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO image_admission_state (singleton) VALUES (true)
ON CONFLICT (singleton) DO NOTHING;

CREATE TABLE image_budget_periods (
  scope text NOT NULL CHECK (scope IN ('free', 'all')),
  period_kind text NOT NULL CHECK (period_kind IN ('day', 'month')),
  period_start date NOT NULL,
  reserved_micro_usd bigint NOT NULL DEFAULT 0 CHECK (reserved_micro_usd >= 0),
  spent_micro_usd bigint NOT NULL DEFAULT 0 CHECK (spent_micro_usd >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (scope, period_kind, period_start)
);

CREATE INDEX image_budget_periods_retention_idx
  ON image_budget_periods (period_start, scope, period_kind);

CREATE TABLE image_owner_limits (
  owner_key text PRIMARY KEY,
  window_start date NOT NULL,
  create_attempts integer NOT NULL DEFAULT 0 CHECK (create_attempts >= 0),
  image_attempts integer NOT NULL DEFAULT 0 CHECK (image_attempts >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX image_owner_limits_retention_idx
  ON image_owner_limits (updated_at, owner_key);

CREATE TABLE image_jobs (
  id uuid PRIMARY KEY,
  owner_key text NOT NULL,
  user_id text REFERENCES "user" (id) ON DELETE SET NULL,
  guest_owner_hash char(64),
  action text NOT NULL CHECK (action IN ('remove-background', 'blur-background')),
  state text NOT NULL CHECK (state IN ('awaiting_upload', 'queued', 'processing', 'ready', 'failed', 'expired')),
  create_idempotency_key uuid NOT NULL,
  create_body_hash char(64) NOT NULL,
  upload_key text NOT NULL UNIQUE,
  upload_expires_at timestamptz NOT NULL,
  awaiting_upload_expires_at timestamptz NOT NULL,
  upload_content_type text CHECK (upload_content_type IS NULL OR upload_content_type IN ('image/jpeg', 'image/png', 'image/webp')),
  job_expires_at timestamptz,
  due_at timestamptz NOT NULL DEFAULT now(),
  canonical_key text UNIQUE,
  canonical_sha256 char(64),
  canonical_bytes integer CHECK (canonical_bytes IS NULL OR canonical_bytes > 0),
  input_bytes integer CHECK (input_bytes IS NULL OR input_bytes > 0),
  source_width integer CHECK (source_width IS NULL OR source_width > 0),
  source_height integer CHECK (source_height IS NULL OR source_height > 0),
  preview_source_key text UNIQUE,
  preview_key text UNIQUE,
  preview_mask_key text UNIQUE,
  full_mask_key text UNIQUE,
  preview_bytes integer CHECK (preview_bytes IS NULL OR preview_bytes >= 0),
  preview_width integer CHECK (preview_width IS NULL OR preview_width > 0),
  preview_height integer CHECK (preview_height IS NULL OR preview_height > 0),
  artifact_bytes bigint NOT NULL DEFAULT 0 CHECK (artifact_bytes >= 0 AND artifact_bytes <= 134217728),
  lease_token uuid,
  lease_until timestamptz,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 2),
  financial_reservation_micro_usd bigint NOT NULL CHECK (financial_reservation_micro_usd > 0),
  financial_actual_micro_usd bigint NOT NULL DEFAULT 0 CHECK (financial_actual_micro_usd >= 0),
  free_budget boolean NOT NULL DEFAULT false,
  budget_day date NOT NULL,
  budget_month date NOT NULL,
  safe_error_code text,
  ready_at timestamptz,
  terminal_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((user_id IS NULL) = (guest_owner_hash IS NOT NULL)),
  CHECK ((lease_token IS NULL) = (lease_until IS NULL)),
  CHECK (state <> 'ready' OR (ready_at IS NOT NULL AND job_expires_at IS NOT NULL AND preview_key IS NOT NULL))
);

CREATE UNIQUE INDEX image_jobs_one_pending_owner_idx
  ON image_jobs (owner_key)
  WHERE state IN ('awaiting_upload', 'queued', 'processing');
CREATE INDEX image_jobs_queue_idx
  ON image_jobs (state, due_at, created_at, id)
  WHERE state = 'queued';
CREATE INDEX image_jobs_lease_idx
  ON image_jobs (lease_until, id)
  WHERE state = 'processing';
CREATE INDEX image_jobs_expiry_idx
  ON image_jobs (job_expires_at, id)
  WHERE state IN ('ready', 'failed', 'expired');
CREATE INDEX image_jobs_upload_expiry_idx
  ON image_jobs (upload_expires_at, id)
  WHERE state IN ('awaiting_upload', 'queued', 'processing');
CREATE INDEX image_jobs_owner_idx
  ON image_jobs (owner_key, created_at DESC, id);

CREATE TABLE usage_reservations (
  id uuid PRIMARY KEY,
  job_id uuid NOT NULL UNIQUE REFERENCES image_jobs (id) ON DELETE CASCADE,
  owner_key text NOT NULL,
  user_id text REFERENCES "user" (id) ON DELETE RESTRICT,
  period_index integer,
  state text NOT NULL CHECK (state IN ('reserved', 'consumed', 'released')),
  reserved_micro_usd bigint NOT NULL CHECK (reserved_micro_usd > 0),
  settled_micro_usd bigint NOT NULL DEFAULT 0 CHECK (settled_micro_usd >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  settled_at timestamptz,
  CHECK ((user_id IS NULL) = (period_index IS NULL))
);

CREATE INDEX usage_reservations_owner_idx
  ON usage_reservations (owner_key, created_at DESC);
CREATE INDEX usage_reservations_user_period_idx
  ON usage_reservations (user_id, period_index, state)
  WHERE user_id IS NOT NULL;

CREATE TABLE image_operations (
  owner_key text NOT NULL,
  operation text NOT NULL CHECK (operation IN ('submit', 'cancel', 'claim', 'render', 'download')),
  idempotency_key uuid NOT NULL,
  body_hash char(64) NOT NULL,
  resource_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'accepted' CHECK (status IN ('accepted', 'done')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_key, operation, idempotency_key)
);

CREATE INDEX image_operations_retention_idx
  ON image_operations (created_at, owner_key);

CREATE TABLE image_renders (
  id uuid PRIMARY KEY,
  job_id uuid NOT NULL REFERENCES image_jobs (id) ON DELETE CASCADE,
  owner_key text NOT NULL,
  strength integer NOT NULL CHECK (strength BETWEEN 0 AND 40),
  settings_hash char(64) NOT NULL,
  state text NOT NULL CHECK (state IN ('queued', 'processing', 'ready', 'failed', 'expired')),
  output_key text UNIQUE,
  output_bytes integer CHECK (output_bytes IS NULL OR output_bytes >= 0),
  lease_token uuid,
  lease_until timestamptz,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 2),
  safe_error_code text,
  budget_reserved_micro_usd bigint NOT NULL CHECK (budget_reserved_micro_usd > 0),
  budget_day date NOT NULL,
  budget_month date NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (job_id, settings_hash),
  CHECK ((lease_token IS NULL) = (lease_until IS NULL))
);

CREATE INDEX image_renders_queue_idx
  ON image_renders (state, created_at, id)
  WHERE state = 'queued';
CREATE INDEX image_renders_job_idx
  ON image_renders (job_id, created_at);

CREATE TABLE image_artifacts (
  object_key text PRIMARY KEY,
  job_id uuid NOT NULL REFERENCES image_jobs (id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('upload', 'canonical', 'preview_source', 'preview', 'preview_mask', 'full_mask', 'render', 'staging')),
  bytes bigint NOT NULL CHECK (bytes >= 0 AND bytes <= 134217728),
  delete_after timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz
);

CREATE INDEX image_artifacts_expiry_idx
  ON image_artifacts (delete_after, object_key)
  WHERE deleted_at IS NULL;
CREATE INDEX image_artifacts_job_idx
  ON image_artifacts (job_id, object_key);

CREATE TABLE image_delete_queue (
  object_key text PRIMARY KEY,
  job_id uuid NOT NULL REFERENCES image_jobs (id) ON DELETE CASCADE,
  due_at timestamptz NOT NULL,
  attempts integer NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error_code text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX image_delete_queue_due_idx
  ON image_delete_queue (due_at, object_key);

CREATE TABLE image_render_usage (
  job_id uuid PRIMARY KEY REFERENCES image_jobs (id) ON DELETE CASCADE,
  admitted_variants integer NOT NULL DEFAULT 0 CHECK (admitted_variants BETWEEN 0 AND 3),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE image_rate_counters (
  owner_key text NOT NULL,
  scope text NOT NULL CHECK (scope IN ('create_minute', 'download_minute', 'download_job_day')),
  scope_key text NOT NULL DEFAULT '',
  window_start timestamptz NOT NULL,
  request_count integer NOT NULL CHECK (request_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_key, scope, scope_key)
);

CREATE INDEX image_rate_counters_retention_idx
  ON image_rate_counters (updated_at, owner_key);

CREATE TABLE image_worker_crashes (
  id bigserial PRIMARY KEY,
  safe_code text NOT NULL CHECK (safe_code ~ '^[a-z0-9_]{1,80}$'),
  occurred_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX image_worker_crashes_hour_idx
  ON image_worker_crashes (occurred_at DESC, id);
