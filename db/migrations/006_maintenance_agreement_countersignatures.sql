ALTER TABLE maintenance_agreements
  ADD COLUMN IF NOT EXISTS provider_token_hash text UNIQUE,
  ADD COLUMN IF NOT EXISTS client_signed_at timestamptz,
  ADD COLUMN IF NOT EXISTS provider_signature text,
  ADD COLUMN IF NOT EXISTS provider_signed_at timestamptz;

ALTER TABLE maintenance_agreements
  DROP CONSTRAINT IF EXISTS maintenance_agreements_delivery_status_check,
  DROP CONSTRAINT IF EXISTS maintenance_agreements_draft_signature_check,
  DROP CONSTRAINT IF EXISTS maintenance_agreements_check,
  DROP CONSTRAINT IF EXISTS maintenance_agreements_check1,
  ADD CONSTRAINT maintenance_agreements_delivery_status_check
    CHECK (delivery_status IN ('draft', 'unconfirmed', 'sent', 'signed')),
  ADD CONSTRAINT maintenance_agreements_draft_signature_check CHECK (
    delivery_status <> 'draft'
    OR (
      signed_at IS NULL AND signature IS NULL AND token_hash IS NULL
      AND client_signed_at IS NULL AND provider_signature IS NULL
      AND provider_signed_at IS NULL AND provider_token_hash IS NULL
    )
  );
