import { challenge, enrolled } from "./_shared/admin-factor.js";
import { handleAuthProxyRequest } from "@neon/auth/server";
import { adminAccessGranted, allowDevelopmentSignup, getAdminIdentity, localAdminLogin, sameOrigin } from "./_shared/admin-auth.js";

const routes = {
  "/api/auth/sign-up/email": "POST",
  "/api/auth/sign-in/email": "POST",
  "/api/auth/get-session": "GET",
  "/api/auth/sign-out": "POST",
  "/api/auth/email-otp/request-password-reset": "POST",
  "/api/auth/email-otp/reset-password": "POST",
  "/api/auth/admin-factor": "POST",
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
    "/api/auth/admin-factor",
    "/api/auth/admin-session",
  ],
};

export default async (request) => {
  const url = new URL(request.url);
  const method = routes[url.pathname];

  if (!method
    || (url.pathname === "/api/auth/sign-up/email" && !allowDevelopmentSignup())
    || (url.pathname === "/api/auth/admin-factor" && localAdminLogin(request))) {
    return new Response("Not found", { status: 404 });
  }
  if (request.method !== method) {
    return new Response("Method not allowed", { status: 405, headers: { Allow: method } });
  }
  if (method === "POST" && !sameOrigin(request)) {
    return new Response("Forbidden", { status: 403 });
  }
  if (url.pathname === "/api/auth/admin-session" || url.pathname === "/api/auth/admin-factor") {
    const identity = await getAdminIdentity(request);
    let response;
    if (identity instanceof Response) {
      // Netlify Dev falls through to static routing on a custom path that returns 403.
      response = identity.status === 403 ? Response.json({ roles: [] }) : identity;
    } else if (method === "POST") {
      response = await challenge(request, identity);
    } else if (await adminAccessGranted(request, identity)) {
      response = Response.json({ id: identity.id, roles: ["admin"] });
    } else {
      response = Response.json({ roles: [], factor: await enrolled(identity.id) ? "verify" : "setup", id: identity.id });
    }
    response.headers.set("Cache-Control", "no-store");
    return response;
  }

  const { NEON_AUTH_BASE_URL: baseUrl, NEON_AUTH_COOKIE_SECRET: cookieSecret } = process.env;
  if (!baseUrl || !cookieSecret || cookieSecret.length < 32) {
    return Response.json({ message: "Authentication is unavailable." }, { status: 503 });
  }

  let response = await handleAuthProxyRequest({
    request,
    path: url.pathname.slice("/api/auth/".length),
    baseUrl,
    cookieSecret,
  });
  if (response.status === 404 && localAdminLogin(request)) {
    response = Response.json({
      message: "Neon Auth endpoint not found. Check the development branch and NEON_AUTH_BASE_URL in .env, then restart Netlify Dev.",
    }, { status: 503 });
  }
  if (url.pathname === "/api/auth/sign-out") {
    response.headers.append("Set-Cookie", "hq_factor=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict");
  }
  response.headers.set("Cache-Control", "no-store");
  return response;
};
