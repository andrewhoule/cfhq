import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import handler from "../netlify/functions/time-entries.mjs";

test("timers persist and only their owner can stop them", {
  skip: process.env.NEON_BRANCH !== "development" || !process.env.DATABASE_URL,
}, async t => {
  const sql = neon(process.env.DATABASE_URL);
  const owner = randomUUID();
  const other = randomUUID();
  const replacement = randomUUID();
  const organization = randomUUID();
  const original = process.env;
  process.env = { ...original, NETLIFY_DEV: "true", NEON_AUTH_BASE_URL: "https://auth.example.com",
    NEON_ADMIN_USER_IDS: [owner, other].join(",") };
  t.after(async () => {
    process.env = original;
    t.mock.restoreAll();
    await sql.transaction([
      sql`DELETE FROM time_entries WHERE user_id IN (${owner}, ${other})`,
      sql`DELETE FROM projects WHERE id = ${replacement}`,
      sql`DELETE FROM organizations WHERE id = ${organization}`,
    ]);
  });

  const realFetch = globalThis.fetch;
  let user = owner;
  t.mock.method(globalThis, "fetch", (url, options) =>
    String(url.url ?? url).startsWith("https://auth.example.com/")
      ? Response.json({ user: { id: user }, session: { id: "test" } })
      : realFetch(url, options));
  const origin = "http://localhost:8890";
  const request = body => handler(new Request(origin + "/.netlify/functions/time-entries", {
    method: body ? "POST" : "GET", headers: { origin, cookie: "__Secure-neon-auth.session_token=test" },
    body: JSON.stringify(body),
  }));
  const [project] = await sql`SELECT id FROM projects LIMIT 1`;
  const start = { action: "start", description: "Timer test", projectId: project?.id };
  const responses = await Promise.all([request(start), request(start)]);
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 409]);
  const { active } = await (await request()).json();
  assert.equal(active.description, start.description);
  assert.equal(active.projectId, project?.id ?? null);
  const stop = { action: "stop", id: active.id };
  user = other;
  assert.equal((await request(stop)).status, 409);
  user = owner;
  const result = await (await request(stop)).json();
  assert.equal(result.active, null);
  assert.ok(result.entries.some(entry => entry.id === active.id && entry.stoppedAt));
  assert.equal((await request(stop)).status, 409);

  const edit = {
    action: "edit", id: active.id,
    startedAt: new Date(Date.now() - 60000).toISOString(),
    stoppedAt: new Date().toISOString(),
  };
  assert.equal((await request({ ...edit, stoppedAt: edit.startedAt })).status, 400);
  assert.equal((await request({ ...edit, startedAt: "invalid" })).status, 400);
  const edited = await (await request(edit)).json();
  const saved = edited.entries.find(entry => entry.id === active.id);
  assert.equal(saved.startedAt, edit.startedAt);
  assert.equal(saved.stoppedAt, edit.stoppedAt);

  assert.equal(saved.projectId, active.projectId);
  assert.equal((await request({ ...edit, projectId: "invalid" })).status, 400);
  assert.equal((await request({ ...edit, projectId: randomUUID() })).status, 409);
  await sql.transaction([
    sql`INSERT INTO organizations (id, name) VALUES (${organization}, ${'Test ' + organization})`,
    sql`INSERT INTO projects (id, name, organization_id) VALUES (${replacement}, 'Reassignment test', ${organization})`,
  ]);
  const changeProject = async projectId => {
    const data = await (await request({ ...edit, projectId })).json();
    const entry = data.entries.find(item => item.id === active.id);
    assert.equal(entry.projectId, projectId);
    assert.equal(entry.description, start.description);
    assert.equal(entry.startedAt, edit.startedAt);
    assert.equal(entry.stoppedAt, edit.stoppedAt);
  };
  await changeProject(replacement);
  const afterTimeEdit = await (await request(edit)).json();
  assert.equal(afterTimeEdit.entries.find(item => item.id === active.id).projectId, replacement);
  await changeProject(null);
  await changeProject(active.projectId);

  const resume = { action: "resume", id: active.id };
  const resumed = await (await request(resume)).json();
  assert.equal((await request({ ...edit, id: resumed.active.id })).status, 409);
  assert.notEqual(resumed.active.id, active.id);
  assert.equal(resumed.active.description, active.description);
  assert.equal(resumed.active.projectId, active.projectId);
  assert.ok(resumed.entries.some(entry => entry.id === active.id));
  assert.equal((await request(resume)).status, 409);
  assert.equal((await request({ action: "delete", id: resumed.active.id })).status, 409);
  const deleted = await (await request({ action: "delete", id: active.id })).json();
  assert.equal(deleted.active.id, resumed.active.id);
  assert.ok(!deleted.entries.some(entry => entry.id === active.id));
  assert.equal((await sql`SELECT id FROM time_entries WHERE id = ${active.id}`).length, 0);
});

test("reports include the full period and clip completed entries at both boundaries", {
  skip: process.env.NEON_BRANCH !== "development" || !process.env.DATABASE_URL,
}, async t => {
  const sql = neon(process.env.DATABASE_URL);
  const owner = randomUUID();
  const project = randomUUID();
  const original = process.env;
  process.env = { ...original, NETLIFY_DEV: "true", NEON_AUTH_BASE_URL: "https://auth.example.com",
    NEON_ADMIN_USER_IDS: owner };
  t.after(async () => {
    process.env = original;
    t.mock.restoreAll();
    await sql.transaction([
      sql`DELETE FROM time_entries WHERE user_id = ${owner}`,
      sql`DELETE FROM projects WHERE id = ${project}`,
    ]);
  });
  const realFetch = globalThis.fetch;
  t.mock.method(globalThis, "fetch", (url, options) =>
    String(url.url ?? url).startsWith("https://auth.example.com/")
      ? Response.json({ user: { id: owner }, session: { id: "test" } })
      : realFetch(url, options));
  const [contact] = await sql`SELECT id FROM audience_contacts LIMIT 1`;
  if (!contact) return t.skip("A contact is needed for the project fixture.");
  await sql.transaction([
    sql`INSERT INTO projects (id, name, contact_id) VALUES (${project}, 'Report test', ${contact.id})`,
    sql`INSERT INTO time_entries (user_id, project_id, started_at, stopped_at)
      SELECT ${owner}, ${project}::uuid, t, t + interval '1 minute'
      FROM generate_series('2001-01-01 01:00Z'::timestamptz, '2001-01-01 01:25Z', interval '1 minute') t`,
    sql`INSERT INTO time_entries (user_id, project_id, started_at, stopped_at) VALUES
      (${owner}, ${project}, '2000-12-31 23:30Z', '2001-01-01 00:30Z'),
      (${owner}, ${project}, '2001-01-01 23:45Z', '2001-01-02 01:00Z'),
      (${owner}, ${project}, '2001-01-01 10:00Z', null)`,
  ]);
  const report = (from, until) => handler(new Request(
    'http://localhost:8890/.netlify/functions/time-entries?view=report&from=' + from + '&until=' + until,
    { headers: { cookie: "__Secure-neon-auth.session_token=test" } },
  ));
  const result = await report('2001-01-01T00:00Z', '2001-01-02T00:00Z');
  assert.equal(result.status, 200);
  const row = (await result.json()).projects.find(item => item.id === project);
  assert.equal(row.entries, 28);
  assert.equal(row.milliseconds, 71 * 60000);
  assert.equal(row.details.length, row.entries);
  assert.equal(Date.parse(row.details[0].stoppedAt), Date.parse('2001-01-02T00:00Z'));
  assert.equal(Date.parse(row.details.at(-1).startedAt), Date.parse('2001-01-01T00:00Z'));
  assert.equal(row.details.reduce((sum, entry) =>
    sum + Date.parse(entry.stoppedAt) - Date.parse(entry.startedAt), 0), row.milliseconds);
  assert.equal((await report('2001-01-02', '2001-01-01')).status, 400);
});
