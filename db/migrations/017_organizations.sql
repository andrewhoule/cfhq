-- Run once in a transaction. Keep the existing contact text and agreement snapshots.
CREATE TABLE organizations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (name <> '' AND name = trim(name)),
  website text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  notes text NOT NULL DEFAULT ''
);

ALTER TABLE audience_contacts ADD COLUMN organization_id uuid REFERENCES organizations(id);
ALTER TABLE projects ADD COLUMN organization_id uuid REFERENCES organizations(id),
  ALTER COLUMN contact_id DROP NOT NULL,
  ADD CONSTRAINT projects_client_required CHECK (contact_id IS NOT NULL OR organization_id IS NOT NULL);
ALTER TABLE maintenance_agreements ADD COLUMN organization_id uuid REFERENCES organizations(id);

-- Only exact trimmed names match. Never choose arbitrarily between conflicting websites.
INSERT INTO organizations (name, website)
SELECT trim(organization), CASE WHEN count(DISTINCT nullif(trim(website), '')) = 1
  THEN max(trim(website)) ELSE '' END
FROM audience_contacts
WHERE nullif(trim(organization), '') IS NOT NULL
GROUP BY trim(organization);

UPDATE audience_contacts c SET organization_id = o.id
FROM organizations o WHERE trim(c.organization) = o.name;
UPDATE projects p SET organization_id = c.organization_id
FROM audience_contacts c WHERE c.id = p.contact_id AND c.organization_id IS NOT NULL;

-- A signer may have moved since signing. Use the recorded company, never their current one.
INSERT INTO organizations (name)
SELECT DISTINCT trim(organization) FROM maintenance_agreements
WHERE nullif(trim(organization), '') IS NOT NULL ON CONFLICT DO NOTHING;
UPDATE maintenance_agreements a SET organization_id = o.id
FROM organizations o WHERE trim(a.organization) = o.name;

CREATE INDEX audience_contacts_organization_idx ON audience_contacts (organization_id);
CREATE INDEX projects_organization_idx ON projects (organization_id);
CREATE INDEX maintenance_agreements_organization_idx ON maintenance_agreements (organization_id);

-- Support existing contact writers and inline creation in the same transaction.
CREATE FUNCTION link_contact_organization() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.organization_id := NULL;
  IF nullif(trim(NEW.organization), '') IS NOT NULL THEN
    SELECT id INTO NEW.organization_id FROM organizations WHERE name = trim(NEW.organization);
    IF NEW.organization_id IS NULL THEN
      INSERT INTO organizations (name, website) VALUES (trim(NEW.organization), coalesce(trim(NEW.website), ''))
      ON CONFLICT (name) DO UPDATE SET name = excluded.name RETURNING id INTO NEW.organization_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER contact_organization BEFORE INSERT OR UPDATE OF organization ON audience_contacts
FOR EACH ROW EXECUTE FUNCTION link_contact_organization();
