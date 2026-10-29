-- Add the editing tools that reserve credits per successful batch item.
-- Keep this additive so the checksums of already-applied migrations stay stable.
ALTER TABLE batch_credit_operations
  DROP CONSTRAINT batch_credit_operations_task_check,
  ADD CONSTRAINT batch_credit_operations_task_check
    CHECK (task IN ('resize', 'compress', 'convert', 'crop', 'watermark'));
