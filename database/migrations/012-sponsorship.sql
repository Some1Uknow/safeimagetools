-- Isolated from Premium billing. Ten physical rows are the inventory authority.
CREATE TABLE sponsor_settings (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton), delivery_enabled boolean NOT NULL DEFAULT false,
 checkout_enabled boolean NOT NULL DEFAULT false
);
INSERT INTO sponsor_settings DEFAULT VALUES;
CREATE TABLE sponsor_campaigns (
 id uuid PRIMARY KEY, user_id text NOT NULL UNIQUE REFERENCES "user"(id),
 revision integer NOT NULL DEFAULT 1, destination text NOT NULL, original_key text NOT NULL, optimized_key text NOT NULL,
 review text NOT NULL DEFAULT 'pending' CHECK(review IN ('pending','approved','rejected','suspended')),
 findings jsonb NOT NULL DEFAULT '{}', screened_at timestamptz, reviewed_by text, review_note text,
 subscription_id text UNIQUE, customer_id text, billing_status text NOT NULL DEFAULT 'none', paid_until timestamptz,
 cancel_at_period_end boolean NOT NULL DEFAULT false, last_verified_at timestamptz,
 served bigint NOT NULL DEFAULT 0, last_served_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sponsor_checkouts (
 id uuid PRIMARY KEY, campaign_id uuid NOT NULL REFERENCES sponsor_campaigns(id),
 subscription_id text,
 state text NOT NULL DEFAULT 'creating' CHECK(state IN ('creating','pending','unknown','confirmed','closed')),
 session_id text UNIQUE, checkout_url text, safe_error text, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE sponsor_campaigns ADD COLUMN current_attempt_id uuid REFERENCES sponsor_checkouts(id);
CREATE TABLE sponsor_slots (
 position smallint PRIMARY KEY CHECK(position BETWEEN 1 AND 10),
 campaign_id uuid UNIQUE REFERENCES sponsor_campaigns(id), attempt_id uuid UNIQUE REFERENCES sponsor_checkouts(id),
 reserved_until timestamptz, CHECK(campaign_id IS NOT NULL OR (attempt_id IS NULL AND reserved_until IS NULL))
);
INSERT INTO sponsor_slots(position) SELECT generate_series(1,10);
CREATE TABLE sponsor_events (
 webhook_id text PRIMARY KEY, subscription_id text NOT NULL, campaign_id uuid,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','done','failed')),
 attempts integer NOT NULL DEFAULT 0, due_at timestamptz NOT NULL DEFAULT now(), safe_error text,
 received_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sponsor_daily (
 campaign_id uuid NOT NULL REFERENCES sponsor_campaigns(id), day date NOT NULL,
 impressions bigint NOT NULL DEFAULT 0, clicks bigint NOT NULL DEFAULT 0, PRIMARY KEY(campaign_id,day)
);
-- Short-lived random permits, no IP, UA, cookie or visitor identifier persisted.
CREATE TABLE sponsor_permits (
 token_hash text PRIMARY KEY, campaign_id uuid NOT NULL REFERENCES sponsor_campaigns(id), revision integer NOT NULL,
 issued_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL,
 impressed_at timestamptz, clicked_at timestamptz
);
CREATE INDEX sponsor_permits_expiry ON sponsor_permits(expires_at);
CREATE TABLE sponsor_traffic (
 day date PRIMARY KEY, pageviews bigint NOT NULL CHECK(pageviews>=0), countries jsonb NOT NULL,
 max_sample_interval double precision NOT NULL CHECK(max_sample_interval>=1), updated_at timestamptz NOT NULL,
 source text NOT NULL CHECK(source='rumPageloadEventsAdaptiveGroups'), host text NOT NULL CHECK(host='safeimagetools.com'), site_tag text NOT NULL
);
CREATE TABLE sponsor_jobs (
 name text PRIMARY KEY, next_run_at timestamptz NOT NULL DEFAULT now(), last_success_at timestamptz, safe_error text
);
INSERT INTO sponsor_jobs(name) VALUES ('traffic'),('maintenance');
CREATE TABLE sponsor_waitlist (
 user_id text PRIMARY KEY REFERENCES "user"(id), email text NOT NULL UNIQUE, opted_in boolean NOT NULL,
 unsubscribe_hash text UNIQUE NOT NULL, notified_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE sponsor_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor text NOT NULL, action text NOT NULL,
 campaign_id uuid, revision integer, note text, created_at timestamptz NOT NULL DEFAULT now()
);
