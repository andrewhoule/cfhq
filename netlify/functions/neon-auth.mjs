import { handleAuthProxyRequest } from "@neon/auth/server";
import { allowDevelopmentSignup, getNeonAdminSession, sameOrigin } from "./_shared/admin-auth.js";

const routes = {
  "/api/auth/sign-up/email": "POST",
  "/api/auth/sign-in/email": "POST",
  "/api/auth/get-session": "GET",
  "/api/auth/sign-out": "POST",
  "/api/auth/email-otp/request-password-reset": "POST",
  "/api/auth/email-otp/reset-password": "POST",
  "/api/auth/admin-session": "GET",
};

export const config = {
  path: [
    "/api/auth/sign-up/email",
    "/api/auth/sign-in/email",
    "/api/auth/get-session",
    "/api/auth/sign-out",
    "/api/auth/email-otp/request-password-reset",
    "/api/auth/email-otp/reset-password",
    "/api/auth/admin-session",
  ],
};

export default async (request) => {
  const url = new URL(request.url);
  const method = routes[url.pathname];

  if (!method || (url.pathname === "/api/auth/sign-up/email" && !allowDevelopmentSignup())) {
    return new Response("Not found", { status: 404 });
  }
  if (request.method !== method) {
    return new Response("Method not allowed", { status: 405, headers: { Allow: method } });
  }
  if (method === "POST" && !sameOrigin(request)) {
    return new Response("Forbidden", { status: 403 });
  }
  if (url.pathname === "/api/auth/admin-session") {
    const session = await getNeonAdminSession(request);
    // Netlify Dev falls through to static routing on a custom path that returns 403.
    const response = session.status === 403 ? Response.json({ roles: [] }) : session;
    response.headers.set("Cache-Control", "no-store");
    return response;
  }

  const { NEON_AUTH_BASE_URL: baseUrl, NEON_AUTH_COOKIE_SECRET: cookieSecret } = process.env;
  if (!baseUrl || !cookieSecret || cookieSecret.length < 32) {
    return Response.json({ message: "Authentication is unavailable." }, { status: 503 });
  }

  const response = await handleAuthProxyRequest({
    request,
    path: url.pathname.slice("/api/auth/".length),
    baseUrl,
    cookieSecret,
  });
  response.headers.set("Cache-Control", "no-store");
  return response;
};
