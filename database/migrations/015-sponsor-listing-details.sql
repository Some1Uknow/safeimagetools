-- Listing details captured on the popup checkout form.
ALTER TABLE sponsor_campaigns
 ADD COLUMN IF NOT EXISTS product_name text,
 ADD COLUMN IF NOT EXISTS contact_name text,
 ADD COLUMN IF NOT EXISTS contact_email text;
