-- Run in one transaction after 017. Preserve legacy colors for unlinked projects.
ALTER TABLE public.organizations ADD COLUMN color text NOT NULL DEFAULT '#0f766e'
  CHECK (color ~ '^#[0-9a-fA-F]{6}$');

UPDATE public.organizations o SET color = latest.color
FROM (
  SELECT DISTINCT ON (organization_id) organization_id, color
  FROM public.projects WHERE organization_id IS NOT NULL
  ORDER BY organization_id, updated_at DESC, created_at DESC, id DESC
) latest WHERE o.id = latest.organization_id;

DO $$
BEGIN
  IF to_regrole('cf_development_sync_reader') IS NOT NULL THEN
    GRANT SELECT (color) ON public.organizations TO cf_development_sync_reader;
  END IF;
END $$;
