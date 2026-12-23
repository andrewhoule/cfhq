import { sameOrigin } from "./_shared/admin-auth.js";
import { readSignableAgreement, signAgreement, signingTokenPattern } from "./_shared/maintenance-agreements-store.mjs";
import { notifyAgreementSignature } from "./_shared/maintenance-agreement-mail.mjs";

const json = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const unavailable = () => json({ error: "This agreement link is invalid or has already been used." }, 410);

export default async (request) => {
  if (!["GET", "POST"].includes(request.method)) {
    return new Response(null, { status: 405, headers: { Allow: "GET, POST" } });
  }
  const token = request.headers.get("Authorization")?.match(/^Bearer ([\w-]+)$/)?.[1];
  if (!token || !signingTokenPattern.test(token)) return unavailable();

  try {
    if (request.method === "GET") {
      const agreement = await readSignableAgreement(token);
      return agreement ? json({ agreement }) : unavailable();
    }
    if (!sameOrigin(request)) return json({ error: "Forbidden." }, 403);
    const agreement = await signAgreement(token);
    if (!agreement) return unavailable();
    await notifyAgreementSignature(agreement, request.url);
    return json({ signed: true, agreement });
  } catch (error) {
    console.error("Unable to access maintenance agreement.", error.code || error.name);
    return json({ error: "Unable to process the maintenance agreement." }, 500);
  }
};
