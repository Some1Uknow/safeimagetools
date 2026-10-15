ALTER TABLE image_jobs
  ADD COLUMN retained_released_at timestamptz;

UPDATE image_admission_state
   SET retained_count = (
     SELECT count(*)::int FROM image_jobs WHERE retained_released_at IS NULL
   ),
       updated_at = now()
 WHERE singleton = true;

ALTER TABLE image_rate_counters
  DROP CONSTRAINT image_rate_counters_scope_check,
  ADD CONSTRAINT image_rate_counters_scope_check
    CHECK (scope IN ('create_minute', 'create_ip_minute', 'download_minute', 'download_job_day'));

ALTER TABLE image_delete_queue
  ADD COLUMN lease_token uuid,
  ADD COLUMN lease_until timestamptz,
  ADD CONSTRAINT image_delete_queue_lease_pair_check
    CHECK ((lease_token IS NULL) = (lease_until IS NULL));

CREATE INDEX image_jobs_awaiting_expiry_idx
  ON image_jobs (awaiting_upload_expires_at, id)
  WHERE state = 'awaiting_upload';

CREATE INDEX image_jobs_queued_expiry_idx
  ON image_jobs (due_at, id)
  WHERE state = 'queued';

CREATE TABLE image_job_financial_audit (
  job_id uuid PRIMARY KEY,
  owner_key text NOT NULL,
  user_id text,
  action text NOT NULL CHECK (action IN ('remove-background', 'blur-background')),
  outcome text NOT NULL CHECK (outcome IN ('ready', 'failed', 'expired')),
  attempts integer NOT NULL CHECK (attempts BETWEEN 0 AND 2),
  reservation_micro_usd bigint NOT NULL CHECK (reservation_micro_usd > 0),
  actual_micro_usd bigint NOT NULL CHECK (actual_micro_usd >= 0),
  usage_state text CHECK (usage_state IS NULL OR usage_state IN ('reserved', 'consumed', 'released')),
  usage_reserved_micro_usd bigint CHECK (usage_reserved_micro_usd IS NULL OR usage_reserved_micro_usd > 0),
  usage_settled_micro_usd bigint CHECK (usage_settled_micro_usd IS NULL OR usage_settled_micro_usd >= 0),
  budget_day date NOT NULL,
  budget_month date NOT NULL,
  created_at timestamptz NOT NULL,
  terminal_at timestamptz NOT NULL
);

CREATE INDEX image_job_financial_audit_owner_idx
  ON image_job_financial_audit (owner_key, terminal_at DESC);

CREATE INDEX image_delete_queue_lease_idx
  ON image_delete_queue (lease_until, object_key)
  WHERE lease_until IS NOT NULL;
