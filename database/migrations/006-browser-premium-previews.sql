-- Existing ready jobs keep their stored preview. New paid jobs need only canonical + full mask.
ALTER TABLE image_jobs ADD COLUMN client_preview boolean NOT NULL DEFAULT false;

DO $$
DECLARE old_check text;
BEGIN
  SELECT conname INTO STRICT old_check
    FROM pg_constraint
   WHERE conrelid = 'image_jobs'::regclass AND contype = 'c'
     AND pg_get_constraintdef(oid) LIKE '%ready_at%preview_key%';
  EXECUTE format('ALTER TABLE image_jobs DROP CONSTRAINT %I', old_check);
END $$;

ALTER TABLE image_jobs ADD CONSTRAINT image_jobs_ready_artifacts_check CHECK (
  state <> 'ready' OR (
    ready_at IS NOT NULL AND job_expires_at IS NOT NULL AND
    ((NOT client_preview AND preview_key IS NOT NULL) OR
     (client_preview AND NOT free_budget AND canonical_key IS NOT NULL AND full_mask_key IS NOT NULL))
  )
);
