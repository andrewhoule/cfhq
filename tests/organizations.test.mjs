import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { neon } from '@neondatabase/serverless';
import organizations from '../netlify/functions/organizations.mjs';
import contacts from '../netlify/functions/contacts.mjs';
import projects from '../netlify/functions/projects.mjs';
import entries from '../netlify/functions/time-entries.mjs';
import { saveAgreementDraft } from '../netlify/functions/_shared/maintenance-agreements-store.mjs';

test('organization membership, project ownership, historical agreements and report totals', {
  skip: process.env.NEON_BRANCH !== 'development' || !process.env.DATABASE_URL,
}, async t => {
  const sql = neon(process.env.DATABASE_URL);
  const id = randomUUID();
  const name = 'Test ' + id;
  const renamed = name + ' renamed';
  const email = id + '@example.invalid';
  const original = process.env;
  process.env = { ...original, NETLIFY_DEV: 'true', NEON_AUTH_BASE_URL: 'https://auth.example.com', NEON_ADMIN_USER_IDS: id };
  t.after(async () => {
    process.env = original;
    t.mock.restoreAll();
    await sql.transaction([
      sql`DELETE FROM time_entries WHERE user_id = ${id}`,
      sql`DELETE FROM projects WHERE name = ${name}`,
      sql`DELETE FROM maintenance_agreements WHERE id = ${id}`,
      sql`DELETE FROM audience_contacts WHERE email = ${email}`,
      sql`DELETE FROM organizations WHERE name IN (${name}, ${renamed})`,
    ]);
  });
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, 'fetch', (url, options) =>
    String(url.url ?? url).startsWith('https://auth.example.com/')
      ? Response.json({ user: { id }, session: { id: 'test' } })
      : realFetch(url, options));
  const origin = 'http://localhost:8890';
  async function request(handler, body, query = '') {
    const response = await handler(new Request(origin + '/' + query, {
      method: body ? body.id ? 'PUT' : 'POST' : 'GET',
      headers: { origin, cookie: '__Secure-neon-auth.session_token=test' },
      body: body ? JSON.stringify(body) : undefined,
    }));
    const data = await response.json();
    assert.ok(response.ok, data.error);
    return data;
  }
  const remove = organizationId => organizations(new Request(origin + '/', {
    method: 'DELETE',
    headers: { origin, cookie: '__Secure-neon-auth.session_token=test' },
    body: JSON.stringify({ id: organizationId }),
  }));
  const { organization: empty } = await request(organizations, { name });
  assert.equal((await remove(empty.id)).status, 200);
  assert.equal((await remove(empty.id)).status, 404);
  const person = { organization: name, email };
  const { record: first } = await request(contacts, { record: { ...person, firstName: 'First' } });
  const { record: second } = await request(contacts, { record: { ...person, firstName: 'Second' } });
  const organizationId = first.organizationId;
  assert.ok(organizationId);
  assert.equal(second.organizationId, organizationId);
  const detail = () => request(organizations, null, '?id=' + organizationId);
  assert.equal((await remove(organizationId)).status, 409);
  assert.equal((await detail()).contacts.length, 2);
  const { project } = await request(projects, { name, organizationId });
  assert.equal(project.contactId, null);
  assert.equal(project.organization, name);
  const update = await request(projects, { id: project.id, name, organizationId, contactId: first.id });
  assert.equal(update.project.contactId, first.id);
  await saveAgreementDraft({ id, title: name, contactId: first.id, startDate: '2026-01-01', endDate: '2026-12-31', termsContent: {} });
  await sql`UPDATE organizations SET notes = 'Existing notes' WHERE id = ${organizationId}`;
  await request(organizations, { id: organizationId, name: renamed, website: 'example.org', address: 'Test address' });
  await request(contacts, { id: first.id, record: { firstName: 'First', email, organization: '' } });
  await sql`INSERT INTO time_entries (user_id,project_id,started_at,stopped_at)
    VALUES (${id},${project.id},'2026-01-01 10:00Z','2026-01-01 11:00Z')`;
  const data = await detail();
  assert.equal(data.contacts.length, 1);
  assert.equal(data.agreements[0].id, id);
  assert.equal(data.projects[0].milliseconds, 3600000);
  const [snapshot] = await sql`SELECT organization FROM maintenance_agreements WHERE id = ${id}`;
  assert.equal(snapshot.organization, name);
  const report = await request(entries, null, '?view=report&from=2026-01-01&until=2026-01-02');
  assert.equal(report.projects.find(p => p.id === project.id).organization, renamed);
  const list = await request(organizations);
  const listed = list.organizations.find(org => org.id === organizationId);
  assert.equal(listed.milliseconds, 3600000);
  assert.equal('notes' in listed, false);
  assert.equal('notes' in data.organization, false);
  const [stored] = await sql`SELECT notes FROM organizations WHERE id = ${organizationId}`;
  assert.equal(stored.notes, 'Existing notes');
  assert.equal(listed.address, 'Test address');
});
