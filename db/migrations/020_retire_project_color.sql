-- Run after deploying the organization color readers. Preserve the original
-- per-project values for recovery, including projects without an organization.
CREATE TABLE public.project_color_archive AS
  SELECT id AS project_id, color FROM public.projects;
ALTER TABLE public.projects DROP COLUMN color;
