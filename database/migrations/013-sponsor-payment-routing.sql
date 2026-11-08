-- Route sponsor refund/dispute receipts without adding provider I/O to core billing webhooks.
ALTER TABLE sponsor_campaigns ADD COLUMN source_payment_id text UNIQUE;
