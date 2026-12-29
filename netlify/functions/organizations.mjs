import { neon } from '@neondatabase/serverless';
import { requireAdmin } from './_shared/admin-auth.js';

const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const validId = id => typeof id === 'string' && /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id);

export default async request => {
  const method = request.method;
  if (!['GET', 'POST', 'PUT', 'DELETE'].includes(method)) return new Response(null, { status: 405 });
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
      if (id === null) {
        const organizations = await sql`
          SELECT o.id, o.name, o.website, o.address,
            (SELECT count(*)::int FROM audience_contacts WHERE organization_id = o.id) AS contacts,
            (SELECT count(*)::int FROM projects WHERE organization_id = o.id) AS projects,
            (SELECT count(*)::int FROM maintenance_agreements WHERE organization_id = o.id) AS agreements,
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
        sql`SELECT id, name, website, address FROM organizations WHERE id = ${id}`,
        sql`SELECT id, first_name AS "firstName", last_name AS "lastName", email, website
            FROM audience_contacts WHERE organization_id = ${id} ORDER BY last_name, first_name`,
        sql`SELECT p.id, p.name, p.color, p.contact_id AS "contactId",
              coalesce(sum(extract(epoch FROM e.stopped_at - e.started_at) * 1000), 0)::float8 AS milliseconds
            FROM projects p LEFT JOIN time_entries e ON e.project_id = p.id
            WHERE p.organization_id = ${id} GROUP BY p.id ORDER BY lower(p.name)`,
        sql`SELECT id, title, client_name AS "clientName", delivery_status AS status, signed_at AS "signedAt"
            FROM maintenance_agreements WHERE organization_id = ${id} ORDER BY created_at DESC`,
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
    if (!name) return json({ error: 'Enter an organization name.' }, 400);
    if (method === 'POST') {
      const [organization] = await sql`INSERT INTO organizations (name, website, address)
        VALUES (${name}, ${website}, ${address}) RETURNING id, name, website, address`;
      return json({ organization }, 201);
    }
    if (!validId(input.id)) return json({ error: 'Invalid organization.' }, 400);
    const [[organization]] = await sql.transaction([
      sql`UPDATE organizations SET name = ${name}, website = ${website}, address = ${address}
          WHERE id = ${input.id} RETURNING id, name, website, address`,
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
