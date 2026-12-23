ALTER TABLE maintenance_agreements
  ADD COLUMN IF NOT EXISTS title varchar(120);
