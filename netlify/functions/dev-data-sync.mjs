import { randomUUID } from "node:crypto";
import { neon, Client, SqlTemplate } from "@neondatabase/serverless";
import { requireAdmin } from "./_shared/admin-auth.js";
import { nextCampaignSend, useNeonCampaigns } from "./_shared/campaign-storage.mjs";

const json = (body, status = 200) => Response.json(body, {
  status,
  headers: { "Cache-Control": "no-store" },
});

const endpoint = (url) => new URL(url).hostname.replace(/-pooler\./, ".");

async function syncAll(source, targetUrl) {
  // Support production sources on either side of migration 018.
  const columns = await source`
    SELECT table_name FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name IN ('organizations', 'projects') AND column_name = 'color'`;
  const hasColor = table => columns.some(column => column.table_name === table);
  const orgColor = hasColor('organizations') ? source`o.color`
    : hasColor('projects') ? source`coalesce((
        SELECT nullif(p.color, '#0f766e') FROM public.projects p WHERE p.organization_id = o.id
        ORDER BY p.updated_at DESC, p.created_at DESC, p.id DESC LIMIT 1
      ), '#a3a3a3')` : source`'#a3a3a3'`;
  // Older production branches have only the contact and agreement name snapshots.
  const [{ migrated, imports }] = await source`
    SELECT to_regclass('public.organizations') IS NOT NULL AS migrated,
      to_regclass('public.agreement_documents') IS NOT NULL AS imports`;
  const agreementOrg = migrated ? source`organization_id` : source`NULL::uuid AS organization_id`;
  const projectOrg = migrated ? source`organization_id` : source`NULL::uuid AS organization_id`;
  // Read one consistent snapshot before changing any development records.
  const [contacts, [campaign], agreements, templates, projects, entries, organizations, documents] = await source.transaction([
    source`SELECT to_jsonb(contact) AS contact FROM public.audience_contacts AS contact`,
    source`SELECT state FROM public.email_campaign_state WHERE singleton`,
    source`SELECT to_jsonb(agreement) AS agreement FROM (
      SELECT id, title, contact_id, ${agreementOrg}, client_name, client_email, organization, website,
        start_date, end_date, terms_version, terms_content, created_at, delivery_status,
        sent_at, signed_at, signature, client_signed_at, provider_signature, provider_signed_at
      FROM public.maintenance_agreements
    ) AS agreement`,
    source`SELECT id, name, terms_content, updated_at, is_default
      FROM public.maintenance_agreement_templates
      ORDER BY (id = 'hourly-maintenance') DESC, name, id`,
    source`SELECT id, name, contact_id, ${projectOrg}, budgeted_hours, created_at, updated_at FROM public.projects`,
    source`SELECT id, user_id, project_id, description, started_at, stopped_at FROM public.time_entries`,
    migrated ? source`SELECT id, name, website, address, notes, ${orgColor} AS color FROM public.organizations o` : source`SELECT NULL WHERE false`,
    imports ? source`SELECT id, organization_id, contact_id, client_name, title, signed_on::text,
        start_date::text, end_date::text, notes, created_at::text, encode(sha256(pdf), 'hex') AS digest
      FROM public.agreement_documents` : source`SELECT NULL WHERE false`,
  ], { readOnly: true, isolationLevel: "RepeatableRead" });

  const state = campaign?.state;
  if (!state?.settings || !Array.isArray(state.emails)) {
    throw new Error("Production campaign storage is unavailable.");
  }
  if (!templates.length) throw new Error("No production templates to sync.");
  if (!templates.some(row => row.is_default)) templates[0].is_default = true;

  // Invalidate open development editors even when the campaign IDs match.
  for (const email of state.emails) email.revision = randomUUID();
  const contactData = JSON.stringify(contacts.map(row => row.contact));
  const agreementData = JSON.stringify(agreements.map(({ agreement }) => {
    // A null provider hash means a legacy client-only agreement. Keep countersigning
    // enabled locally without copying production signing credentials.
    if (!agreement.provider_signature && !agreement.signed_at && agreement.delivery_status !== "draft") {
      agreement.provider_token_hash = randomUUID();
    }
    return agreement;
  }));

  const target = (strings, ...values) => new SqlTemplate(strings, values).toParameterizedQuery();
  const statements = [
    target`LOCK TABLE public.audience_contacts, public.email_campaign_state,
      public.maintenance_agreements, public.maintenance_agreement_templates,
      public.projects, public.time_entries, public.organizations IN SHARE ROW EXCLUSIVE MODE`,
    ...(imports ? [target`LOCK TABLE public.agreement_documents IN SHARE ROW EXCLUSIVE MODE`] : []),
    target`DELETE FROM public.time_entries`,
    target`DELETE FROM public.projects`,
    target`DELETE FROM public.maintenance_agreements`,
    ...(imports ? [target`DELETE FROM public.agreement_documents`] : []),
    target`DELETE FROM public.maintenance_agreement_templates`,
    target`DELETE FROM public.audience_contacts`,
    ...(migrated ? [
      target`DELETE FROM public.organizations`,
      target`INSERT INTO public.organizations
        SELECT * FROM jsonb_populate_recordset(NULL::public.organizations, ${JSON.stringify(organizations)}::jsonb)`,
    ] : []),
    target`INSERT INTO public.audience_contacts
      SELECT * FROM jsonb_populate_recordset(NULL::public.audience_contacts, ${contactData}::jsonb)`,
    target`INSERT INTO public.projects (id, name, contact_id, budgeted_hours, created_at, updated_at, organization_id)
      SELECT p.id, p.name, p.contact_id, p.budgeted_hours, p.created_at, p.updated_at,
        CASE WHEN ${migrated} THEN p.organization_id ELSE c.organization_id END
      FROM jsonb_populate_recordset(NULL::public.projects, ${JSON.stringify(projects)}::jsonb) p
      LEFT JOIN public.audience_contacts c ON c.id = p.contact_id`,
    target`INSERT INTO public.time_entries (id, user_id, project_id, description, started_at, stopped_at, suppress_reminder)
      SELECT id, user_id, project_id, description, started_at, stopped_at, true
      FROM jsonb_populate_recordset(NULL::public.time_entries, ${JSON.stringify(entries)}::jsonb)`,
    target`INSERT INTO public.email_campaign_state (state, next_send_at)
      VALUES (${JSON.stringify(state)}::jsonb, ${nextCampaignSend(state)})
      ON CONFLICT (singleton) DO UPDATE
      SET state = EXCLUDED.state, next_send_at = EXCLUDED.next_send_at, revision = gen_random_uuid()`,
    target`INSERT INTO public.maintenance_agreement_templates (id, name, terms_content, updated_at, is_default)
      SELECT id, name, terms_content, updated_at, COALESCE(is_default, false)
      FROM jsonb_to_recordset(${JSON.stringify(templates)}::jsonb)
      AS templates(id text, name text, terms_content jsonb, updated_at timestamptz, is_default boolean)`,
    target`INSERT INTO public.maintenance_agreements
      SELECT * FROM jsonb_populate_recordset(NULL::public.maintenance_agreements, ${agreementData}::jsonb)`,
    ...(migrated ? [] : [
      target`INSERT INTO public.organizations (name)
        SELECT DISTINCT trim(organization) FROM public.maintenance_agreements
        WHERE nullif(trim(organization), '') IS NOT NULL ON CONFLICT DO NOTHING`,
      target`UPDATE public.maintenance_agreements a SET organization_id = o.id
        FROM public.organizations o WHERE trim(a.organization) = o.name`,
    ]),
  ];

  // Keep one development transaction while transferring PDFs one at a time.
  // A single HTTP batch can exceed the request limit with just a few files.
  const client = new Client({ connectionString: targetUrl });
  await client.connect();
  try {
    await client.query("BEGIN");
    for (const { query, params } of statements) await client.query(query, params);
    for (const { digest, ...metadata } of documents) {
      const [file] = await source`SELECT pdf FROM public.agreement_documents
        WHERE id = ${metadata.id} AND sha256(pdf) = decode(${digest}, 'hex')`;
      if (!file) throw new Error("Imported agreement changed during sync.");
      await client.query(`
        INSERT INTO public.agreement_documents
          (id, organization_id, contact_id, client_name, title, signed_on, start_date, end_date, notes, created_at, pdf)
        SELECT id, organization_id, contact_id, client_name, title, signed_on, start_date, end_date, notes, created_at, $2
        FROM jsonb_populate_record(NULL::public.agreement_documents, $1::jsonb)`,
        [JSON.stringify(metadata), file.pdf]);
    }
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    await client.end();
  }

  return {
    contacts: contacts.length, emails: state.emails.length,
    agreements: agreements.length + documents.length, importedAgreements: documents.length, templates: templates.length,
    projects: projects.length, timeEntries: entries.length,
  };
}

export default async (request) => {
  const { DATABASE_URL, PRODUCTION_SYNC_DATABASE_URL, NETLIFY_DEV, NEON_BRANCH } = process.env;
  const { hostname } = new URL(request.url);
  if (NETLIFY_DEV !== "true" || NEON_BRANCH !== "development"
    || !["localhost", "127.0.0.1", "[::1]"].includes(hostname)) {
    return new Response(null, { status: 404 });
  }
  if (request.method !== "POST") {
    return new Response(null, { status: 405, headers: { Allow: "POST" } });
  }
  const authError = await requireAdmin(request, { checkOrigin: true });
  if (authError) return authError;

  const { scope } = (await request.json().catch(() => null)) ?? {};
  if (scope !== "all") return json({ error: "Reload the page to use Sync From Production." }, 400);
  try {
    if (!DATABASE_URL || !PRODUCTION_SYNC_DATABASE_URL || endpoint(DATABASE_URL) === endpoint(PRODUCTION_SYNC_DATABASE_URL)) {
      return json({ error: "Configure separate development and read-only production database connections." }, 503);
    }
    if (!useNeonCampaigns()) {
      return json({ error: "Enable Neon campaign storage in development before syncing emails." }, 503);
    }
    const source = neon(PRODUCTION_SYNC_DATABASE_URL);
    const counts = await syncAll(source, DATABASE_URL);
    return json({ counts });
  } catch (error) {
    console.error("Development sync failed.", scope, error.code || error.name);
    if (error.code === "42P01" || error.code === "42703") {
      return json({ error: "Sync requires the latest database migrations in both environments. No changes were made." }, 503);
    }
    if (error.code === "42501") {
      return json({ error: "Sync failed. Check read access in production and write access in development." }, 403);
    }
    return json({ error: "Unable to sync from production. Check the local Functions log." }, 500);
  }
};
