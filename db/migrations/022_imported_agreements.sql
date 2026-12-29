-- Keep original signed files outside signing workflows and development sync.
CREATE TABLE public.agreement_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid NOT NULL REFERENCES public.organizations(id) DEFERRABLE INITIALLY DEFERRED,
  contact_id uuid,
  client_name text NOT NULL,
  title varchar(120) NOT NULL CHECK (trim(title) <> ''),
  signed_on date NOT NULL,
  start_date date NOT NULL,
  end_date date CHECK (end_date >= start_date),
  notes text NOT NULL DEFAULT '',
  pdf bytea NOT NULL CHECK (octet_length(pdf) BETWEEN 1 AND 4000000),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX agreement_documents_org_idx ON public.agreement_documents (organization_id);
REVOKE ALL ON public.agreement_documents FROM PUBLIC;

CREATE VIEW public.agreement_directory WITH (security_invoker = true) AS
SELECT id, organization_id, contact_id, title, client_name, organization, website,
       start_date, end_date, created_at, delivery_status, signed_at, signature,
       client_signed_at, provider_signature, provider_signed_at,
       NULL::date AS signed_on, NULL::text AS import_status
FROM public.maintenance_agreements
UNION ALL
SELECT d.id, d.organization_id, c.id, d.title, d.client_name, o.name, o.website,
       d.start_date, d.end_date, d.created_at, 'imported', NULL, NULL, NULL, NULL, NULL,
       d.signed_on, CASE WHEN d.end_date < (now() AT TIME ZONE 'America/New_York')::date
                         THEN 'expired' ELSE 'active' END
FROM public.agreement_documents d JOIN public.organizations o ON o.id = d.organization_id
LEFT JOIN public.audience_contacts c ON c.id = d.contact_id;
