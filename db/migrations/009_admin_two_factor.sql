CREATE TABLE IF NOT EXISTS hq_admin_factors (
  user_id text PRIMARY KEY,
  encrypted_secret text,
  recovery_hashes text[] NOT NULL DEFAULT '{}',
  last_step bigint NOT NULL DEFAULT -1,
  attempts integer NOT NULL DEFAULT 0,
  window_start timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE hq_admin_factors ENABLE ROW LEVEL SECURITY;
