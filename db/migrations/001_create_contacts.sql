CREATE TABLE IF NOT EXISTS audience_contacts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  first_name text,
  last_name text,
  email text,
  phone text,
  address text,
  city text,
  state text,
  zip text,
  country text,
  organization text,
  website text,
  maintenance_agreement_sent_on date,
  maintenance_agreement_ends_on date,
  notes text,
  unsubscribed boolean NOT NULL DEFAULT false,
  tags text[] NOT NULL DEFAULT '{}'
);
