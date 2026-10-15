ALTER TABLE checkout_attempts
  ADD COLUMN verification_count integer NOT NULL DEFAULT 0
    CHECK (verification_count BETWEEN 0 AND 10),
  ADD COLUMN last_verification_requested_at timestamptz;
