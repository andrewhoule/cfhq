import assert from "node:assert/strict";
import test from "node:test";
import auth from "../netlify/functions/neon-auth.mjs";
import { requireAdmin } from "../netlify/functions/_shared/admin-auth.js";

test("only local Netlify Dev with development data skips the admin second factor", async t => {
  const previous = process.env;
  process.env = { ...previous, NETLIFY_DEV: "true", NEON_BRANCH: "development",
    NEON_AUTH_BASE_URL: "https://auth.example.com", NEON_ADMIN_USER_IDS: "admin" };
  t.after(() => { process.env = previous; });
  delete process.env.ADMIN_2FA_KEY;
  delete process.env.DATABASE_URL;
  t.mock.method(globalThis, "fetch", async () => Response.json({
    user: { id: "admin" }, session: { id: "session" },
  }));

  const headers = { cookie: "__Secure-neon-auth.session_token=test" };
  const local = new Request("http://localhost:8890/api/auth/admin-session", { headers });
  assert.deepEqual(await (await auth(local)).json(), { id: "admin", roles: ["admin"] });
  assert.equal(await requireAdmin(local), null);
  assert.equal((await requireAdmin(new Request(local.url))).status, 401);
  assert.equal((await auth(new Request("http://localhost:8890/api/auth/admin-factor", { method: "POST" }))).status, 404);
  process.env.NEON_ADMIN_USER_IDS = "other";
  assert.equal((await requireAdmin(local)).status, 403);
  process.env.NEON_ADMIN_USER_IDS = "admin";
  const hosted = new Request("https://hq.example.com/api/auth/admin-session", { headers });
  assert.equal((await requireAdmin(hosted)).status, 401);
  process.env.NEON_BRANCH = "production";
  assert.equal((await requireAdmin(local)).status, 401);
  process.env.NEON_BRANCH = "development";
  delete process.env.NETLIFY_DEV;
  assert.equal((await requireAdmin(local)).status, 401);
  assert.equal((await requireAdmin(hosted)).status, 401);
});

test("missing Neon endpoints give setup guidance only in local development", async t => {
  const previous = process.env;
  process.env = { ...previous, NETLIFY_DEV: "true", NEON_BRANCH: "development",
    NEON_AUTH_BASE_URL: "https://auth.example.com", NEON_AUTH_COOKIE_SECRET: "x".repeat(32) };
  t.after(() => { process.env = previous; });
  t.mock.method(globalThis, "fetch", async () => new Response("Not found", { status: 404 }));
  const signOut = origin => auth(new Request(origin + "/api/auth/sign-out", {
    method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: "{}",
  }));
  const response = await signOut("http://localhost:8890");
  assert.equal(response.status, 503);
  assert.match((await response.json()).message, /NEON_AUTH_BASE_URL/);
  assert.equal(response.headers.get("Cache-Control"), "no-store");
  assert.equal((await signOut("https://hq.example.com")).status, 404);
});
