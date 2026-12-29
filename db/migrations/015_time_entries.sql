CREATE TABLE IF NOT EXISTS time_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  project_id uuid REFERENCES projects(id),
  description text NOT NULL DEFAULT '',
  started_at timestamptz(3) NOT NULL DEFAULT now(),
  stopped_at timestamptz(3),
  CHECK (stopped_at >= started_at)
);

CREATE UNIQUE INDEX IF NOT EXISTS time_entries_running_user_idx
  ON time_entries (user_id) WHERE stopped_at IS NULL;
CREATE INDEX IF NOT EXISTS time_entries_started_idx ON time_entries (started_at DESC);
CREATE INDEX IF NOT EXISTS time_entries_project_idx ON time_entries (project_id);
