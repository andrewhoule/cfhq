import { effectiveStatus } from './_shared/agreement-status.mjs';
import { neon } from '@neondatabase/serverless';
import { requireAdmin } from './_shared/admin-auth.js';

const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const validId = id => typeof id === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id);

export default async request => {
  const method = request.method;
  if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) return new Response(null, { status: 405 });
  const denied = await requireAdmin(request, { checkOrigin: method !== 'GET' });
  if (denied) return denied;
  const { DATABASE_URL, NETLIFY_DEV, NEON_BRANCH } = process.env;
  if (!DATABASE_URL || (NETLIFY_DEV === 'true' && NEON_BRANCH !== 'development')) {
    return json({ error: 'Configure the organization database.' }, 503);
  }
  const sql = neon(DATABASE_URL);
  try {
    if (method === 'GET') {
      const id = new URL(request.url).searchParams.get('id');
      if (new URL(request.url).searchParams.has('choices')) {
        return json({ organizations: await sql`SELECT id, name FROM organizations ORDER BY lower(name), name` });
      }
      const agreementStatus = sql`CASE
        WHEN import_status IS NOT NULL OR signed_at IS NOT NULL
          OR (signature IS NOT NULL AND provider_signature IS NOT NULL) THEN ${effectiveStatus(sql)}
        WHEN delivery_status = 'sent' THEN 'pending'
        ELSE coalesce(delivery_status, 'none')
      END`;
      if (id === null) {
        const organizations = await sql`
          SELECT o.id, o.name, o.website, o.address, o.color,
            (SELECT count(*)::int FROM audience_contacts WHERE organization_id = o.id) AS contacts,
            (SELECT count(*)::int FROM projects WHERE organization_id = o.id) AS projects,
            (SELECT count(*)::int FROM agreement_directory WHERE organization_id = o.id) AS agreements,
            (SELECT jsonb_object_agg(status, count) FROM (
              SELECT ${agreementStatus} AS status, count(*)::int AS count
              FROM agreement_directory WHERE organization_id = o.id
              GROUP BY 1
            ) maintenance_statuses) AS "maintenanceSummary",
            coalesce(t.ms, 0) AS milliseconds
          FROM organizations o LEFT JOIN (
            SELECT p.organization_id, sum(extract(epoch FROM e.stopped_at - e.started_at) * 1000)::float8 AS ms
            FROM projects p JOIN time_entries e ON e.project_id = p.id WHERE e.stopped_at IS NOT NULL
            GROUP BY p.organization_id
          ) t ON t.organization_id = o.id ORDER BY lower(o.name), o.name`;
        return json({ organizations });
      }
      if (!validId(id)) return json({ error: 'Invalid organization.' }, 400);
      const [[organization], contacts, projects, agreements] = await sql.transaction([
        sql`SELECT id, name, website, address, color FROM organizations WHERE id = ${id}`,
        sql`SELECT id, first_name AS "firstName", last_name AS "lastName", email, website
            FROM audience_contacts WHERE organization_id = ${id} ORDER BY last_name, first_name`,
        sql`SELECT p.id, p.name, o.color, p.contact_id AS "contactId",
              coalesce(sum(extract(epoch FROM e.stopped_at - e.started_at) * 1000), 0)::float8 AS milliseconds
            FROM projects p JOIN organizations o ON o.id = p.organization_id LEFT JOIN time_entries e ON e.project_id = p.id
            WHERE p.organization_id = ${id} GROUP BY p.id, o.color ORDER BY lower(p.name)`,
        sql`SELECT id, title, client_name AS "clientName", ${agreementStatus} AS status, signed_at AS "signedAt"
            FROM agreement_directory WHERE organization_id = ${id} ORDER BY created_at DESC`,
      ], { readOnly: true, isolationLevel: 'RepeatableRead' });
      if (!organization) return json({ error: 'Organization not found.' }, 404);
      return json({ organization, contacts, projects, agreements });
    }

    const input = await request.json().catch(() => null);
    if (method === 'DELETE') {
      if (!validId(input?.id)) return json({ error: 'Invalid organization.' }, 400);
      const [deleted] = await sql`DELETE FROM organizations WHERE id = ${input.id} RETURNING id`;
      return deleted ? json(deleted) : json({ error: 'Organization not found.' }, 404);
    }
    const [name, website, address] = ['name', 'website', 'address'].map(key =>
      typeof input?.[key] === 'string' ? input[key].trim() : '');
    const color = input?.color ?? null;
    if (color !== null && (typeof color !== 'string' || !/^#[0-9a-f]{6}$/i.test(color))) {
      return json({ error: 'Choose a valid organization color.' }, 400);
    }
    if (method === 'PATCH') {
      if (!validId(input?.id) || !color) return json({ error: 'Choose an organization and color.' }, 400);
      const [organization] = await sql`UPDATE organizations SET color = ${color}
        WHERE id = ${input.id} RETURNING id, color`;
      return organization ? json({ organization }) : json({ error: 'Organization not found.' }, 404);
    }
    if (!name) return json({ error: 'Enter an organization name.' }, 400);
    if (method === 'POST') {
      const [organization] = await sql`INSERT INTO organizations (name, website, address, color)
        VALUES (${name}, ${website}, ${address}, ${color ?? '#a3a3a3'}) RETURNING id, name, website, address, color`;
      return json({ organization }, 201);
    }
    if (!validId(input.id)) return json({ error: 'Invalid organization.' }, 400);
    const [[organization]] = await sql.transaction([
      sql`UPDATE organizations SET name = ${name}, website = ${website}, address = ${address}, color = coalesce(${color}, color)
          WHERE id = ${input.id} RETURNING id, name, website, address, color`,
      sql`UPDATE audience_contacts SET organization = ${name}
          WHERE organization_id = ${input.id} AND trim(organization) IS DISTINCT FROM ${name}`,
    ]);
    return organization ? json({ organization }) : json({ error: 'Organization not found.' }, 404);
  } catch (error) {
    if (method === 'DELETE' && error.code === '23503') {
      return json({ error: 'This organization still has linked contacts, projects, or agreements. Remove those links before deleting it.' }, 409);
    }
    if (error.code === '23505') return json({ error: 'An organization with this name already exists.' }, 409);
    console.error('Organization request failed', error.code || error.name);
    return json({ error: 'Unable to access organizations.' }, 500);
  }
};
