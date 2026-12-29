ALTER TABLE projects
  ADD COLUMN IF NOT EXISTS budgeted_hours numeric
  CHECK (budgeted_hours >= 0 AND budgeted_hours < 'Infinity'::numeric);
