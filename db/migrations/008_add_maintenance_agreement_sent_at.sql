ALTER TABLE maintenance_agreements
  ADD COLUMN IF NOT EXISTS sent_at timestamptz;
