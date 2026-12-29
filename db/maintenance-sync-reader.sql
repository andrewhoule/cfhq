-- Run on production for the dedicated development sync reader.
GRANT SELECT (
  id, title, contact_id, client_name, client_email, organization, website,
  start_date, end_date, terms_version, terms_content, created_at, delivery_status,
  sent_at, signed_at, signature, client_signed_at, provider_signature, provider_signed_at
) ON public.maintenance_agreements TO cf_development_sync_reader;

GRANT SELECT (id, name, terms_content, updated_at, is_default)
ON public.maintenance_agreement_templates TO cf_development_sync_reader;

-- Apply after migration 022 to include original signed PDFs in development sync.
GRANT SELECT (
  id, organization_id, contact_id, client_name, title, signed_on, start_date,
  end_date, notes, created_at, pdf
) ON public.agreement_documents TO cf_development_sync_reader;
