ALTER TABLE maintenance_agreements
  ADD COLUMN IF NOT EXISTS client_token_encrypted text;
