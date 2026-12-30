import { sameOrigin } from "./_shared/admin-auth.js";
import { database, recordAgreementView, readSignableAgreement, signAgreement, signingTokenPattern } from "./_shared/maintenance-agreements-store.mjs";
import { deliverAlerts, notifyAgreementSignature } from "./_shared/notifications.mjs";

const json = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const unavailable = () => json({ error: "This agreement link is invalid or has already been used." }, 410);

export default async (request) => {
  if (!["GET", "POST", "PUT"].includes(request.method)) {
    return new Response(null, { status: 405, headers: { Allow: "GET, POST, PUT" } });
  }
  const token = request.headers.get("Authorization")?.match(/^Bearer ([\w-]+)$/)?.[1];
  if (!token || !signingTokenPattern.test(token)) return unavailable();

  try {
    if (request.method === "GET") {
      const agreement = await readSignableAgreement(token);
      return agreement ? json({ agreement }) : unavailable();
    }
    if (!sameOrigin(request)) return json({ error: "Forbidden." }, 403);
    if (request.method === "PUT") {
      const view = await recordAgreementView(token);
      if (!view) return unavailable();
      if (view.first) await deliverAlerts(database(), request.url, view.id)
        .catch(() => console.error("View notification deferred", view.id));
      return new Response(null, { status: 204 });
    }
    const agreement = await signAgreement(token);
    if (!agreement) return unavailable();
    await notifyAgreementSignature(agreement, request.url);
    return json({ signed: true, agreement });
  } catch (error) {
    console.error("Unable to access maintenance agreement.", error.code || error.name);
    return json({ error: "Unable to process the maintenance agreement." }, 500);
  }
};
