-- Apply with 017 on the source of a development sync.
GRANT SELECT (id, name, website, address, notes) ON public.organizations TO cf_development_sync_reader;
GRANT SELECT (organization_id) ON public.projects, public.maintenance_agreements, public.audience_contacts TO cf_development_sync_reader;
