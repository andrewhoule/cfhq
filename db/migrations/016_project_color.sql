ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS color text NOT NULL DEFAULT '#0f766e'
  CHECK (color ~ '^#[0-9a-fA-F]{6}$');
