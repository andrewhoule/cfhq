CREATE TABLE IF NOT EXISTS maintenance_agreements (
  id uuid PRIMARY KEY,
  contact_id uuid NOT NULL,
  client_name text NOT NULL,
  client_email text NOT NULL,
  organization text NOT NULL,
  website text NOT NULL,
  start_date date NOT NULL,
  end_date date NOT NULL CHECK (end_date >= start_date),
  terms_version integer NOT NULL DEFAULT 1 CHECK (terms_version > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  token_hash text UNIQUE,
  delivery_status text NOT NULL DEFAULT 'unconfirmed' CHECK (delivery_status IN ('unconfirmed', 'sent')),
  signed_at timestamptz,
  signature text,
  CHECK (
    (signed_at IS NULL AND signature IS NULL AND token_hash IS NOT NULL)
    OR (signed_at IS NOT NULL AND signature IS NOT NULL AND token_hash IS NULL)
  )
);
