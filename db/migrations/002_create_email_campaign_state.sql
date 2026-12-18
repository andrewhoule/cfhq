CREATE TABLE IF NOT EXISTS email_campaign_state (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  revision uuid NOT NULL DEFAULT gen_random_uuid(),
  state jsonb NOT NULL,
  next_send_at timestamptz
);
