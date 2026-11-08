-- Listing details captured on the popup checkout form.
ALTER TABLE sponsor_campaigns
 ADD COLUMN product_name text,
 ADD COLUMN contact_name text,
 ADD COLUMN contact_email text;
