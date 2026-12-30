import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import nodemailer from "nodemailer";
import { neon } from "@neondatabase/serverless";
import inbox from "../netlify/functions/notifications.mjs";
import signing from "../netlify/functions/maintenance-agreement-sign.mjs";
import { checkTimers, deliverAlerts } from "../netlify/functions/_shared/notifications.mjs";
import { signAgreementAsProvider, readAgreement } from "../netlify/functions/_shared/maintenance-agreements-store.mjs";
import { notifyAgreementSignature } from "../netlify/functions/_shared/notifications.mjs";

const skip = process.env.NEON_BRANCH !== "development" || !process.env.DATABASE_URL;
const origin = "http://localhost:8890";
const token = () => randomBytes(32).toString("base64url");
const hash = value => createHash("sha256").update(value).digest("hex");

test("timer threshold, concurrent checks, owner isolation, read, dismissal and stop", { skip }, async t => {
  const sql = neon(process.env.DATABASE_URL);
  const user = randomUUID();
  const other = randomUUID();
  const previous = process.env;
  process.env = { ...previous, NETLIFY_DEV: "true", NEON_AUTH_BASE_URL: "https://auth.example.com",
    NEON_ADMIN_USER_IDS: [user,other].join(","), NOTIFICATION_OWNER_ID: randomUUID() };
  t.after(async () => {
    process.env = previous;
    await sql`DELETE FROM time_entries WHERE user_id = ${user}`;
  });
  const realFetch = globalThis.fetch;
  let id = user;
  t.mock.method(globalThis, "fetch", (url, options) =>
    String(url.url ?? url).startsWith("https://auth.example.com/")
      ? Response.json({ user: { id }, session: { id: "test" } }) : realFetch(url, options));
  const request = body => inbox(new Request(origin + "/.netlify/functions/notifications?list=all", {
    method: body ? "POST" : "GET", headers: { origin, cookie: "__Secure-neon-auth.session_token=test" },
    body: JSON.stringify(body),
  }));
  const list = async () => (await request()).json();
  await sql`INSERT INTO time_entries(user_id,started_at) VALUES (${user},now()-interval '3 hours 59 minutes')`;
  await checkTimers(sql,user);
  assert.equal((await list()).timerRunning,true);
  assert.equal((await list()).unread,0);
  await sql`UPDATE time_entries SET started_at=now()-interval '4 hours' WHERE user_id=${user}`;
  await Promise.all([checkTimers(sql,user),checkTimers(sql,user)]);
  const result = await list();
  assert.equal(result.unread,1);
  const alert = result.items[0];
  id = other;
  assert.equal((await list()).timerRunning,false);
  assert.equal((await list()).items.length,0);
  await request({action:"read",id:alert.id});
  await request({action:"dismiss",id:alert.id});
  id = user;
  assert.equal((await list()).unread,1);
  await request({action:"read",id:alert.id});
  assert.equal((await list()).unread,0);
  await request({action:"read-all"});
  await checkTimers(sql,user);
  assert.deepEqual((await list()).items.map(item=>item.id),[alert.id]);
  assert.equal((await request({action:"dismiss",id:alert.id})).status,200);
  await checkTimers(sql,user);
  assert.equal((await list()).items.length,0);
  await sql`UPDATE time_entries SET stopped_at=now() WHERE user_id=${user}`;
  assert.equal((await list()).timerRunning,false);
  const [stored] = await sql`SELECT resolved_at, next_attempt_at FROM admin_notifications WHERE id=${alert.id}`;
  assert.ok(stored.resolved_at);
  assert.equal(stored.next_attempt_at,null);
});

test("client views and both signing orders queue one alert per milestone", {skip}, async t => {
  const sql = neon(process.env.DATABASE_URL);
  const previous = process.env;
  process.env = {...previous, NETLIFY_DEV:"true", NOTIFICATION_OWNER_ID:randomUUID(), AGREEMENT_SIGNING_TOKEN_KEY:"ab".repeat(32)};
  const ids = [randomUUID(), randomUUID()];
  t.after(async () => {
    process.env = previous;
    await sql`DELETE FROM maintenance_agreements WHERE id=ANY(${ids}::uuid[])`;
  });
  const mail = [];
  let fail = true;
  t.mock.method(nodemailer, "createTransport", () => ({sendMail:async message => {
    if (fail) throw new Error("test outage");
    mail.push(message);
    return {accepted: message.to};
  }}));
  for (const id of ids) {
    const client = token(), provider = token();
    await sql`INSERT INTO maintenance_agreements
      (id, contact_id, title, client_name, client_email, organization, website, start_date, end_date, token_hash, provider_token_hash, delivery_status)
      VALUES (${id},${randomUUID()},'Alert test','Test','test@example.com','','',current_date,current_date+30,${hash(client)},${hash(provider)},'sent')`;
    const send = (method, key=client) => signing(new Request(origin + "/.netlify/functions/maintenance-agreement-sign",{
      method,headers:{origin,authorization:'Bearer '+key}
    }));
    assert.equal((await send("GET")).status,200);
    assert.equal((await send("PUT",provider)).status,410);
    assert.equal((await readAgreement(id)).firstViewedAt,null);
    assert.equal((await send("PUT")).status,204);
    const first = (await readAgreement(id)).firstViewedAt;
    assert.ok(first);
    if (fail) {
      fail = false;
      const retry = await sql`UPDATE admin_notifications SET next_attempt_at=now() WHERE agreement_id=${id}
        AND attempts=1 AND email_sent_at IS NULL AND next_attempt_at>now() RETURNING id`;
      assert.equal(retry.length,1);
      await Promise.all([deliverAlerts(sql,origin,id),deliverAlerts(sql,origin,id)]);
    }
    await send("PUT");
    const details = await readAgreement(id);
    assert.deepEqual(details.firstViewedAt,first);
    assert.ok(details.lastViewedAt > first);
    if (id === ids[1]) assert.equal((await send("POST",provider)).status,200);
    assert.equal((await send("POST")).status,200);
    if (id === ids[0]) await notifyAgreementSignature(await signAgreementAsProvider(id),origin);
    const events = await sql`SELECT kind FROM admin_notifications WHERE agreement_id=${id} AND email_sent_at IS NOT NULL ORDER BY created_at`;
    assert.deepEqual(events.map(e=>e.kind),id===ids[0]?["viewed","signed","completed"]:["viewed","completed"]);
  }
  assert.equal(mail.length,7);
  assert.equal(mail.filter(m=>m.to[0].address==="test@example.com").length,2);
});
