import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { requireAdmin } from "./_shared/admin-auth.js";
import { nextCampaignSend, useNeonCampaigns } from "./_shared/campaign-storage.mjs";

const json = (body, status = 200) => Response.json(body, {
  status,
  headers: { "Cache-Control": "no-store" },
});

const endpoint = (url) => new URL(url).hostname.replace(/-pooler\./, ".");

async function syncAudience(source, target) {
  const [rows] = await source.transaction([
    source`SELECT to_jsonb(contact) AS contact FROM public.audience_contacts AS contact`,
  ], { readOnly: true });
  const contacts = JSON.stringify(rows.map(({ contact }) => contact));
  await target.transaction([
    target`LOCK TABLE public.audience_contacts IN SHARE ROW EXCLUSIVE MODE`,
    target`DELETE FROM public.audience_contacts`,
    target`
      INSERT INTO public.audience_contacts
      SELECT * FROM jsonb_populate_recordset(NULL::public.audience_contacts, ${contacts}::jsonb)
    `,
  ]);
  return rows.length;
}

async function syncEmails(source, target) {
  const [[row]] = await source.transaction([
    source`SELECT state FROM public.email_campaign_state WHERE singleton`,
  ], { readOnly: true });
  if (!row?.state?.settings || !Array.isArray(row.state.emails)) {
    throw new Error("Production campaign storage is unavailable.");
  }
  const { state } = row;
  // Invalidate open development editors even when the campaign IDs match.
  for (const email of state.emails) email.revision = randomUUID();
  await target`
    INSERT INTO public.email_campaign_state (state, next_send_at)
    VALUES (${JSON.stringify(state)}::jsonb, ${nextCampaignSend(state)})
    ON CONFLICT (singleton) DO UPDATE
    SET state = EXCLUDED.state, next_send_at = EXCLUDED.next_send_at, revision = gen_random_uuid()
  `;
  return state.emails.length;
}

async function syncAgreements(source, target) {
  const [rows] = await source.transaction([
    source`SELECT to_jsonb(agreement) - 'client_token_encrypted' AS agreement FROM public.maintenance_agreements AS agreement`,
  ], { readOnly: true });
  const agreements = JSON.stringify(rows.map(({ agreement }) => agreement));
  await target.transaction([
    target`LOCK TABLE public.maintenance_agreements IN SHARE ROW EXCLUSIVE MODE`,
    target`DELETE FROM public.maintenance_agreements`,
    target`
      INSERT INTO public.maintenance_agreements
      SELECT * FROM jsonb_populate_recordset(NULL::public.maintenance_agreements, ${agreements}::jsonb)
    `,
  ]);
  return rows.length;
}

async function syncAgreementTemplates(source, target) {
  const [rows] = await source.transaction([
    source`SELECT id, name, terms_content, updated_at,
      (to_jsonb(t)->>'is_default')::boolean AS is_default
      FROM public.maintenance_agreement_templates t
      ORDER BY (id = 'hourly-maintenance') DESC, name, id`,
  ], { readOnly: true });
  if (!rows.length) throw new Error("No production templates to sync.");
  // Older production databases may not have the default column yet.
  if (!rows.some(row => row.is_default)) rows[0].is_default = true;
  const templates = JSON.stringify(rows);
  await target.transaction([
    target`LOCK TABLE public.maintenance_agreement_templates IN SHARE ROW EXCLUSIVE MODE`,
    target`DELETE FROM public.maintenance_agreement_templates`,
    target`
      INSERT INTO public.maintenance_agreement_templates (id, name, terms_content, updated_at, is_default)
      SELECT id, name, terms_content, updated_at, COALESCE(is_default, false)
      FROM jsonb_to_recordset(${templates}::jsonb)
      AS templates(id text, name text, terms_content jsonb, updated_at timestamptz, is_default boolean)
    `,
  ]);
  return rows.length;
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
  if (!["audience", "emails", "agreements", "agreement-templates"].includes(scope)) return json({ error: "Choose a sync scope." }, 400);
  try {
    if (!DATABASE_URL || !PRODUCTION_SYNC_DATABASE_URL || endpoint(DATABASE_URL) === endpoint(PRODUCTION_SYNC_DATABASE_URL)) {
      return json({ error: "Configure separate development and read-only production database connections." }, 503);
    }
    if (scope === "emails" && !useNeonCampaigns()) {
      return json({ error: "Enable Neon campaign storage in development before syncing emails." }, 503);
    }
    const source = neon(PRODUCTION_SYNC_DATABASE_URL);
    const target = neon(DATABASE_URL);
    const sync = { audience: syncAudience, emails: syncEmails, agreements: syncAgreements, "agreement-templates": syncAgreementTemplates }[scope];
    const count = await sync(source, target);
    return json({ count });
  } catch (error) {
    console.error("Development sync failed.", scope, error.code || error.name);
    return json({ error: "Unable to sync from production. Check the local Functions log." }, 500);
  }
};
