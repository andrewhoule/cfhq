CREATE TABLE IF NOT EXISTS maintenance_agreement_templates (
  id text PRIMARY KEY,
  name text NOT NULL,
  terms_content jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO maintenance_agreement_templates (id, name, terms_content)
VALUES
  ('hourly-maintenance', 'Hourly Maintenance', '{"type":"doc","content":[{"type":"heading","attrs":{"level":2},"content":[{"type":"text","text":"Summary"}]},{"type":"paragraph","content":[{"type":"text","text":"Ongoing Maintenance Agreement for continuing support of the client website."}]},{"type":"heading","attrs":{"level":2},"content":[{"type":"text","text":"Type of Work"}]},{"type":"paragraph","content":[{"type":"text","text":"This contract covers the following types of work..."}]},{"type":"bulletList","content":[{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"Design"}]}]},{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"Website Development"}]}]},{"type":"listItem","content":[{"type":"paragraph","content":[{"type":"text","text":"Website Consultation"}]}]}]},{"type":"paragraph","content":[{"type":"text","text":"Work/projects that fall outside of the preceding scope can be discussed on an as-needed basis."}]},{"type":"heading","attrs":{"level":2},"content":[{"type":"text","text":"Hourly Rate"}]},{"type":"paragraph","content":[{"type":"text","text":"All work for this website will be billed at an hourly rate of $90 per hour, and invoiced at the end of each month. If it’s likely the time accrued will go more than 10 hours in a month, Craft and Function agrees to discuss before work continues."}]}]}'),
  ('retainer-maintenance', 'Retainer Maintenance', '{"type":"doc","content":[{"type":"heading","attrs":{"level":2},"content":[{"type":"text","text":"Retainer Agreement"}]}]}')
ON CONFLICT (id) DO NOTHING;
