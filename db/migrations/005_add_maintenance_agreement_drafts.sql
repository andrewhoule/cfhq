ALTER TABLE maintenance_agreements
  DROP CONSTRAINT IF EXISTS maintenance_agreements_delivery_status_check,
  ADD CONSTRAINT maintenance_agreements_delivery_status_check
    CHECK (delivery_status IN ('draft', 'unconfirmed', 'sent'));

ALTER TABLE maintenance_agreements
  DROP CONSTRAINT IF EXISTS maintenance_agreements_check1,
  ADD CONSTRAINT maintenance_agreements_draft_signature_check CHECK (
    (delivery_status = 'draft' AND signed_at IS NULL AND signature IS NULL AND token_hash IS NULL)
    OR (
      delivery_status IN ('unconfirmed', 'sent')
      AND signed_at IS NULL AND signature IS NULL AND token_hash IS NOT NULL
    )
    OR (
      delivery_status IN ('unconfirmed', 'sent')
      AND signed_at IS NOT NULL AND signature IS NOT NULL AND token_hash IS NULL
    )
  );
