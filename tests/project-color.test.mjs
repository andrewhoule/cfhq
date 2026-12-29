import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import handler from "../netlify/functions/projects.mjs";

test("projects retain colors and total completed time across edits", {
  skip: process.env.NEON_BRANCH !== "development" || !process.env.DATABASE_URL,
}, async t => {
  const sql = neon(process.env.DATABASE_URL);
  const owner = randomUUID();
  const original = process.env;
  process.env = { ...original, NETLIFY_DEV: "true", NEON_AUTH_BASE_URL: "https://auth.example.com",
    NEON_ADMIN_USER_IDS: owner };
  t.after(async () => {
    process.env = original;
    t.mock.restoreAll();
  });

  const realFetch = globalThis.fetch;
  const user = owner;
  t.mock.method(globalThis, "fetch", (url, options) =>
    String(url.url ?? url).startsWith("https://auth.example.com/")
      ? Response.json({ user: { id: user }, session: { id: "test" } })
      : realFetch(url, options));
  const origin = "http://localhost:8890";
  const request = (body, method = "POST") => handler(new Request(origin + "/.netlify/functions/projects", {
    method: body ? method : "GET", headers: { origin, cookie: "__Secure-neon-auth.session_token=test" },
    body: JSON.stringify(body),
  }));
  const [contact] = await sql`SELECT id FROM audience_contacts LIMIT 1`;
  if (!contact) return t.skip("Requires a development contact");
  const input = { name: "Color test " + randomUUID(), contactId: contact.id, color: "#f7ab00" };
  t.after(async () => {
    await sql`DELETE FROM time_entries WHERE user_id = ${owner}`;
    await sql`DELETE FROM projects WHERE name = ${input.name}`;
  });
  const { project } = await (await request(input)).json();
  assert.equal(project.color, input.color);
  assert.equal(project.timeSpentMs, 0);
  await sql`INSERT INTO time_entries (user_id, project_id, started_at, stopped_at) VALUES
    (${owner}, ${project.id}, now() - interval '30 hours', now() - interval '5 hours'),
    (${owner}, ${project.id}, now() - interval '3 hours', now() - interval '2 hours'),
    (${owner}, ${project.id}, now() - interval '1 hour', null),
    (${owner}, null, now() - interval '2 hours', now() - interval '1 hour')`;
  const expectedMs = 26 * 60 * 60 * 1000;
  const edit = { ...input, id: project.id, color: "#124abc" };
  assert.equal((await (await request(edit, "PUT")).json()).project.timeSpentMs, expectedMs);
  assert.equal((await request({ ...edit, color: "bad" }, "PUT")).status, 400);
  const { projects } = await (await request()).json();
  const saved = projects.find(p => p.id === project.id);
  assert.equal(saved.color, edit.color);
  assert.equal(saved.timeSpentMs, expectedMs);
});
