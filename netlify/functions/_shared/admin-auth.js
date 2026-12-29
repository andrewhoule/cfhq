import { rememberedDevice, verified } from "./admin-factor.js";
import { extractNeonAuthCookies, handleAuthRequest } from "@neon/auth/server";

const development = () => process.env.NETLIFY_DEV === "true"
  && process.env.NEON_BRANCH === "development";

export const allowDevelopmentSignup = () => development() && Boolean(process.env.NEON_AUTH_BASE_URL);

export const localAdminLogin = request => development()
  && ["localhost", "127.0.0.1", "[::1]"].includes(new URL(request.url).hostname);

export const adminAccessGranted = async (request, identity) =>
  localAdminLogin(request) || verified(request, identity) || rememberedDevice(request, identity);

export const sameOrigin = (request) => request.headers.get("Origin") === new URL(request.url).origin;

export const getAdminIdentity = async (request) => {
  if (!process.env.NEON_AUTH_BASE_URL) {
    return new Response("Admin authentication is unavailable.", { status: 503 });
  }

  const cookie = extractNeonAuthCookies(request.headers);
  if (!cookie) return new Response("Unauthorized", { status: 401 });

  const url = new URL("/api/auth/get-session?disableCookieCache=true", request.url);
  const upstream = await handleAuthRequest(
    process.env.NEON_AUTH_BASE_URL,
    new Request(url, { headers: { Cookie: cookie } }),
    "get-session",
  );
  if (upstream.status === 401) return new Response("Unauthorized", { status: 401 });
  if (!upstream.ok) return new Response("Unable to verify the admin session.", { status: 503 });
  const { user, session } = await upstream.json() ?? {};
  if (!user?.id || !session?.id) return new Response("Unauthorized", { status: 401 });

  const adminIds = (process.env.NEON_ADMIN_USER_IDS || "").split(",").map((id) => id.trim());
  if (!adminIds.includes(user.id)) return new Response("Forbidden", { status: 403 });
  return { id: user.id, email: user.email, sessionId: session.id };
};

export const requireAdminIdentity = async (request, { checkOrigin = false } = {}) => {
  if (checkOrigin && !sameOrigin(request)) {
    return new Response("Forbidden", { status: 403 });
  }

  const identity = await getAdminIdentity(request);
  if (identity instanceof Response) return identity;
  return await adminAccessGranted(request, identity) ? identity : new Response("Two-factor authentication required.", { status: 401 });
};

export const requireAdmin = async (request, options) => {
  const result = await requireAdminIdentity(request, options);
  return result instanceof Response ? result : null;
};

export const toLegacyEvent = async (request) => ({
  httpMethod: request.method,
  body: request.method === "GET" || request.method === "HEAD" ? "" : await request.text(),
});

export const toResponse = ({ statusCode = 200, headers = {}, body = "" }) =>
  new Response(body, { status: statusCode, headers });
