GRANT SELECT (id, name, color, contact_id, budgeted_hours, created_at, updated_at)
ON public.projects TO cf_development_sync_reader;

GRANT SELECT (id, user_id, project_id, description, started_at, stopped_at)
ON public.time_entries TO cf_development_sync_reader;
