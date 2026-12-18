import { extractNeonAuthCookies, handleAuthRequest } from "@neon/auth/server";

export const allowDevelopmentSignup = () => process.env.NETLIFY_DEV === "true"
  && process.env.NEON_BRANCH === "development"
  && Boolean(process.env.NEON_AUTH_BASE_URL);

export const sameOrigin = (request) => request.headers.get("Origin") === new URL(request.url).origin;

export const getNeonAdminSession = async (request) => {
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
  const { user } = await upstream.json() ?? {};
  if (!user?.id) return new Response("Unauthorized", { status: 401 });

  const adminIds = (process.env.NEON_ADMIN_USER_IDS || "").split(",").map((id) => id.trim());
  if (!adminIds.includes(user.id)) return new Response("Forbidden", { status: 403 });
  return Response.json({ id: user.id, roles: ["admin"] });
};

export const requireAdmin = async (request, { checkOrigin = false } = {}) => {
  if (checkOrigin && !sameOrigin(request)) {
    return new Response("Forbidden", { status: 403 });
  }

  const session = await getNeonAdminSession(request);
  return session.ok ? null : session;
};

export const toLegacyEvent = async (request) => ({
  httpMethod: request.method,
  body: request.method === "GET" || request.method === "HEAD" ? "" : await request.text(),
});

export const toResponse = ({ statusCode = 200, headers = {}, body = "" }) =>
  new Response(body, { status: statusCode, headers });
