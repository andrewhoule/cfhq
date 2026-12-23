import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import { TOTP, Secret } from "otpauth";
import QRCode from "qrcode";

const digest = value => createHash("sha256").update(value).digest("hex");
const mac = (...parts) => {
  const key = process.env.ADMIN_2FA_KEY;
  if (!/^[0-9a-f]{64}$/i.test(key || "")) throw new Error("Missing admin 2FA key.");
  return createHmac("sha256", Buffer.from(key, "hex")).update(JSON.stringify(parts)).digest();
};
const matches = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const lifetime = 12 * 60 * 60;

function encrypt(id, secret) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", mac("encryption", id), iv);
  return Buffer.concat([iv, cipher.update(secret), cipher.final(), cipher.getAuthTag()]).toString("base64");
}

function decrypt(id, value) {
  const data = Buffer.from(value, "base64");
  const cipher = createDecipheriv("aes-256-gcm", mac("encryption", id), data.subarray(0, 12));
  cipher.setAuthTag(data.subarray(-16));
  return Buffer.concat([cipher.update(data.subarray(12, -16)), cipher.final()]).toString();
}

const proof = ({ id, sessionId }, expires) => mac("session", id, sessionId, expires).toString("hex");
export function verified(request, identity) {
  const match = /(?:^|;\s*)hq_factor=(\d+)\.([a-f0-9]{64})(?:;|$)/.exec(request.headers.get("cookie") || "");
  return Boolean(match && Number(match[1]) > Date.now() && matches(match[2], proof(identity, match[1])));
}

const deviceLifetime = 30 * 24 * 60 * 60;
const deviceProof = (id, enrollment, expires, nonce) =>
  mac("device", id, enrollment, expires, nonce).toString("hex");

export async function rememberedDevice(request, { id }) {
  const cookie = request.headers.get("cookie") || "";
  const match = /(?:^|;\s*)__Host-hq_device=(\d+)\.([a-f0-9]{32})\.([a-f0-9]{64})(?:;|$)/.exec(cookie);
  if (!match || Number(match[1]) <= Date.now()) return false;
  const [, expires, nonce, signature] = match;
  // Bind trust to this enrollment so replacing an authenticator revokes old devices.
  const sql = neon(process.env.DATABASE_URL);
  const [row] = await sql`SELECT encrypted_secret FROM hq_admin_factors WHERE user_id = ${id}`;
  return Boolean(row?.encrypted_secret && matches(signature, deviceProof(id, row.encrypted_secret, expires, nonce)));
}

function grant(request, identity, enrollment, rememberDevice, recoveryCodes) {
  const expires = String(Date.now() + lifetime * 1000);
  const secure = new URL(request.url).hostname === "localhost" ? "" : "; Secure";
  const response = Response.json({ recoveryCodes }, { headers: {
    "Set-Cookie": `hq_factor=${expires}.${proof(identity, expires)}; Path=/; Max-Age=${lifetime}; HttpOnly; SameSite=Strict${secure}`,
  } });
  if (rememberDevice === true) {
    const until = String(Date.now() + deviceLifetime * 1000);
    const nonce = randomBytes(16).toString("hex");
    const signature = deviceProof(identity.id, enrollment, until, nonce);
    response.headers.append("Set-Cookie",
      `__Host-hq_device=${until}.${nonce}.${signature}; Path=/; Max-Age=${deviceLifetime}; HttpOnly; SameSite=Strict; Secure`);
  }
  return response;
}

const fail = (message, status = 400) => Response.json({ message }, { status });

// A short-lived setup code prevents a password alone from registering the first device.
export function setupCode(id, slot = Math.floor(Date.now() / 900000)) {
  return mac("setup", id, slot).toString("hex").slice(0, 20);
}

export async function challenge(request, identity) {
  const sql = neon(process.env.DATABASE_URL);
  const { id, sessionId, email } = identity;
  const body = await request.json().catch(() => null);
  if (!body || typeof body.code !== "string") return fail("Enter a code.");
  const code = body.code.replace(/[\s-]/g, "").toLowerCase();
  if (!/^(?:\d{6}|[a-f0-9]{20})$/.test(code)) return fail("Check the code and try again.");

  // Reserve an attempt before verification, shared across sessions and function instances.
  const [row] = await sql`
    INSERT INTO hq_admin_factors AS f (user_id, attempts) VALUES (${id}, 1)
    ON CONFLICT (user_id) DO UPDATE SET
      attempts = CASE WHEN f.window_start <= now() - interval '5 minutes' THEN 1 ELSE f.attempts + 1 END,
      window_start = CASE WHEN f.window_start <= now() - interval '5 minutes' THEN now() ELSE f.window_start END
    WHERE f.attempts < 5 OR f.window_start <= now() - interval '5 minutes'
    RETURNING encrypted_secret`;
  if (!row) return fail("Too many attempts. Try again in five minutes.", 429);

  const stored = row.encrypted_secret;
  const invalid = () => fail("Invalid or already used code. Try a new code.");
  if (stored && code.length === 20) {
    const hash = digest(code);
    const used = await sql`UPDATE hq_admin_factors SET attempts = 0,
      recovery_hashes = array_remove(recovery_hashes, ${hash})
      WHERE user_id = ${id} AND ${hash} = ANY(recovery_hashes) RETURNING user_id`;
    return used.length ? grant(request, identity, stored, body.rememberDevice) : invalid();
  }

  if (!stored) {
    const slot = Math.floor(Date.now() / 900000);
    const setup = code.length === 20 ? code : String(body.setup || "");
    if (![slot, slot - 1].some(n => matches(digest(setup), digest(setupCode(id, n))))) {
      return fail("Enter a valid setup code from npm run setup-2fa.");
    }
  }
  // Pending secrets are unique to the authenticated session and never stored until confirmed.
  const secret = stored
    ? decrypt(id, stored)
    : new Secret({ buffer: Uint8Array.from(mac("pending", id, sessionId)).buffer }).base32;
  const totp = new TOTP({ issuer: "CF HQ", label: email, secret });
  if (!stored && code.length === 20) {
    return Response.json({ qr: await QRCode.toDataURL(totp.toString()), secret });
  }
  const timestamp = Date.now();
  const delta = totp.validate({ token: code, timestamp, window: 1 });
  if (delta === null) return invalid();
  const step = Math.floor(timestamp / 30000) + delta;
  if (stored) {
    const used = await sql`UPDATE hq_admin_factors SET attempts = 0, last_step = ${step}
      WHERE user_id = ${id} AND encrypted_secret = ${stored} AND last_step < ${step} RETURNING user_id`;
    return used.length ? grant(request, identity, stored, body.rememberDevice) : invalid();
  }

  const codes = Array.from({ length: 8 }, () => randomBytes(10).toString("hex"));
  const enrollment = encrypt(id, secret);
  const saved = await sql`UPDATE hq_admin_factors SET attempts = 0, last_step = ${step},
    encrypted_secret = ${enrollment}, recovery_hashes = ${codes.map(digest)}::text[]
    WHERE user_id = ${id} AND encrypted_secret IS NULL RETURNING user_id`;
  return saved.length ? grant(request, identity, enrollment, body.rememberDevice, codes) : invalid();
}

export async function enrolled(id) {
  const sql = neon(process.env.DATABASE_URL);
  const rows = await sql`SELECT 1 FROM hq_admin_factors WHERE user_id = ${id} AND encrypted_secret IS NOT NULL`;
  return rows.length > 0;
}
