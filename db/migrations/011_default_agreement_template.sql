ALTER TABLE maintenance_agreement_templates
  ADD COLUMN IF NOT EXISTS is_default boolean NOT NULL DEFAULT false;

CREATE UNIQUE INDEX IF NOT EXISTS maintenance_agreement_templates_one_default
  ON maintenance_agreement_templates (is_default) WHERE is_default;

UPDATE maintenance_agreement_templates
SET is_default = true
WHERE NOT EXISTS (SELECT 1 FROM maintenance_agreement_templates WHERE is_default)
  AND id = (
    SELECT id FROM maintenance_agreement_templates
    ORDER BY (id = 'hourly-maintenance') DESC, name, id LIMIT 1
  );
