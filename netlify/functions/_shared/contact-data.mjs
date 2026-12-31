import { neon } from "@neondatabase/serverless";

const fields = {
  firstName: "first_name",
  lastName: "last_name",
  email: "email",
  phone: "phone",
  address: "address",
  city: "city",
  state: "state",
  zip: "zip",
  country: "country",
  organization: "organization",
  website: "website",
  maintenanceAgreementSentOn: "maintenance_agreement_sent_on",
  maintenanceAgreementEndsOn: "maintenance_agreement_ends_on",
  notes: "notes",
};

export const editableFields = Object.keys(fields);
const queryAudience = async (query, values = []) => {
  if (process.env.NETLIFY_DEV === "true" && (process.env.NEON_BRANCH !== "development" || !process.env.DATABASE_URL)) {
    throw new Error("Set up the Neon development branch before using the local audience.");
  }

  if (!process.env.DATABASE_URL) {
    throw new Error("The Neon audience database is not configured.");
  }

  try {
    const sql = neon(process.env.DATABASE_URL);
    const rows = await sql.query(query, values);
    return rows.map(({ contact, agreement, hasAgreement }) => ({
      hasAgreement,
      id: contact.id,
      organizationId: contact.organization_id ?? null,
      ...Object.fromEntries(Object.entries(fields).map(([field, column]) => [field, contact[column]])),
      maintenanceAgreementSentOn: contact.maintenance_agreement_sent_on || agreement?.sentOn || null,
      maintenanceAgreementEndsOn: contact.maintenance_agreement_ends_on || agreement?.endsOn || null,
      maintenanceSigningStatus: agreement?.status || null,
      unsubscribed: contact.unsubscribed,
      tags: contact.tags,
    }));
  } catch (error) {
    console.error("Neon audience query failed.", error.code || error.name);
    throw new Error("Unable to access the Neon audience.");
  }
};

// Use the latest sent agreement for signature progress, including renewals
// where the previous agreement still has an end date.
const agreementFields = `json_build_object(
    'sentOn', (COALESCE(sent_at, created_at) AT TIME ZONE 'America/New_York')::date,
    'endsOn', CASE WHEN signed_at IS NOT NULL THEN end_date END,
    'status', CASE
      WHEN signed_at IS NOT NULL THEN NULL
      ELSE 'pending' END
  )`;
const latestAgreementOrder = "COALESCE(sent_at, created_at) DESC, created_at DESC, id DESC";

export const readAudience = () => queryAudience(
  `SELECT to_jsonb(c) AS contact, latest.agreement,
     EXISTS (SELECT 1 FROM agreement_directory WHERE contact_id = c.id) AS "hasAgreement"
   FROM audience_contacts c
   LEFT JOIN (
     SELECT DISTINCT ON (contact_id) contact_id, ${agreementFields} AS agreement
     FROM maintenance_agreements WHERE delivery_status IN ('sent', 'signed')
     ORDER BY contact_id, ${latestAgreementOrder}
   ) latest ON latest.contact_id = c.id
   ORDER BY c.id`,
);

const columns = Object.values(fields);
const parameters = columns.map((_, index) => `$${index + 1}`);
const unsubscribedParameter = `$${columns.length + 1}`;
const tagsParameter = `$${columns.length + 2}`;
const idParameter = `$${columns.length + 3}`;
const returning = `RETURNING to_jsonb(audience_contacts) AS contact, (
  SELECT ${agreementFields} FROM maintenance_agreements
  WHERE contact_id = audience_contacts.id AND delivery_status IN ('sent', 'signed')
  ORDER BY ${latestAgreementOrder} LIMIT 1
) AS agreement,
  EXISTS (SELECT 1 FROM agreement_directory WHERE contact_id = audience_contacts.id) AS "hasAgreement"`;

export const mutateNeonAudience = async (action, id, record, unsubscribed) => {
  if (action !== "create" && (typeof id !== "string" || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id))) {
    throw new RangeError("Audience record not found.");
  }

  const values = record && [...editableFields.map((field) => record[field]), unsubscribed, record.tags];
  let rows;
  if (action === "create") {
    rows = await queryAudience(
      `INSERT INTO audience_contacts (${columns.join(", ")}, unsubscribed, tags)
       VALUES (${parameters.join(", ")}, COALESCE(${unsubscribedParameter}::boolean, false), ${tagsParameter}) ${returning}`,
      values,
    );
  } else if (action === "delete") {
    rows = await queryAudience(`DELETE FROM audience_contacts WHERE id = $1 ${returning}`, [id]);
  } else if (action === "notes") {
    rows = await queryAudience(
      `UPDATE audience_contacts SET notes = $1 WHERE id = $2 ${returning}`,
      [record.notes, id],
    );
  } else {
    const assignments = columns.map((column, index) => `${column} = ${parameters[index]}`);
    rows = await queryAudience(
      `UPDATE audience_contacts SET ${assignments.join(", ")},
         unsubscribed = COALESCE(${unsubscribedParameter}::boolean, unsubscribed), tags = ${tagsParameter}
       WHERE id = ${idParameter} ${returning}`,
      [...values, id],
    );
  }

  if (!rows.length) throw new RangeError("Audience record not found.");
  return rows[0];
};
