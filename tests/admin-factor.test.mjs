import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { TOTP } from "otpauth";
import { challenge, enrolled, setupCode, verified } from "../netlify/functions/_shared/admin-factor.js";
import { requireAdmin } from "../netlify/functions/_shared/admin-auth.js";

test("admin enrollment, verification, recovery and attempt limits", {
  skip: process.env.NEON_BRANCH !== "development",
}, async t => {
  const sql = neon(process.env.DATABASE_URL);
  const id = "test-" + randomUUID();
  const identity = { id, email: "test@example.com", sessionId: randomUUID() };
  process.env.ADMIN_2FA_KEY = randomBytes(32).toString("hex");
  t.after(async () => { t.mock.restoreAll(); await sql`DELETE FROM hq_admin_factors WHERE user_id = ${id}`; });
  const url = "https://example.com/api/auth/admin-factor";
  const submit = (code, setup) => challenge(new Request(url, {
    method: "POST", body: JSON.stringify({ code, setup }),
  }), identity);
  const setup = setupCode(id);
  assert.equal(await enrolled(id), false);
  assert.equal((await submit("123456")).status, 400);
  const { secret, qr } = await (await submit(setup)).json();
  assert.match(qr, /^data:image\/png/);
  const totp = new TOTP({ secret });
  const code = totp.generate();
  const result = await submit(code, setup);
  assert.equal(result.status, 200);
  assert.equal(await enrolled(id), true);
  const { recoveryCodes } = await result.json();
  assert.equal(recoveryCodes.length, 8);
  const proof = result.headers.get("set-cookie").split(";")[0];
  const request = new Request(url, { headers: { cookie: "__Secure-neon-auth.session_token=test; " + proof } });
  assert.ok(verified(request, identity));
  assert.ok(!verified(request, { ...identity, sessionId: randomUUID() }));
  assert.ok(!verified(request, { ...identity, id: "other" }));
  assert.equal((await submit(code)).status, 400);
  const next = totp.generate({ timestamp: Date.now() + 30000 });
  const concurrent = await Promise.all([submit(next), submit(next)]);
  assert.deepEqual(concurrent.map(r => r.status).sort(), [200, 400]);
  assert.equal((await submit(recoveryCodes[0])).status, 200);
  for (let i = 0; i < 5; i++) assert.equal((await submit(recoveryCodes[0])).status, 400);
  assert.equal((await submit(recoveryCodes[1])).status, 429);

  process.env.NEON_ADMIN_USER_IDS = id;
  process.env.NEON_AUTH_BASE_URL = "https://auth.example.com";
  t.mock.method(globalThis, "fetch", async () => Response.json({ user: { id }, session: { id: identity.sessionId } }));
  const passwordOnly = new Request(url, { headers: { cookie: "__Secure-neon-auth.session_token=test" } });
  assert.equal((await requireAdmin(passwordOnly)).status, 401);
  assert.equal(await requireAdmin(request), null);
});
