import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import organizations from "../netlify/functions/organizations.mjs";
import handler from "../netlify/functions/projects.mjs";

test("projects inherit organization colors and total completed time across edits", {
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
  const request = (body, method = "POST", endpoint = handler) => endpoint(new Request(origin + "/.netlify/functions/projects", {
    method: body ? method : "GET", headers: { origin, cookie: "__Secure-neon-auth.session_token=test" },
    body: JSON.stringify(body),
  }));
  const name = "Color test " + randomUUID();
  const { organization } = await (await request({ name }, "POST", organizations)).json();
  const input = { name, organizationId: organization.id };
  t.after(async () => {
    await sql`DELETE FROM time_entries WHERE user_id = ${owner}`;
    await sql`DELETE FROM projects WHERE name = ${input.name}`;
    await sql`DELETE FROM organizations WHERE id = ${organization.id}`;
  });
  const { project } = await (await request(input)).json();
  assert.equal(project.color, "#808080");
  const second = await (await request(input)).json();
  const changeColor = color => request({ name, id: organization.id, color }, "PUT", organizations);
  assert.equal((await changeColor("bad")).status, 400);
  assert.equal((await changeColor("#124abc")).status, 200);
  assert.equal(project.timeSpentMs, 0);
  await sql`INSERT INTO time_entries (user_id, project_id, started_at, stopped_at) VALUES
    (${owner}, ${project.id}, now() - interval '30 hours', now() - interval '5 hours'),
    (${owner}, ${project.id}, now() - interval '3 hours', now() - interval '2 hours'),
    (${owner}, ${project.id}, now() - interval '1 hour', null),
    (${owner}, null, now() - interval '2 hours', now() - interval '1 hour')`;
  const expectedMs = 26 * 60 * 60 * 1000;
  const edit = { ...input, id: project.id, color: "#ff0000" };
  assert.equal((await (await request(edit, "PUT")).json()).project.timeSpentMs, expectedMs);

  const { projects } = await (await request()).json();
  const saved = projects.find(p => p.id === project.id);
  assert.equal(saved.color, "#124abc");
  assert.equal(projects.find(p => p.id === second.project.id).color, saved.color);
  assert.equal(saved.timeSpentMs, expectedMs);
});
