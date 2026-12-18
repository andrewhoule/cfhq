import { randomBytes } from "node:crypto";
import { requireAdmin } from "./_shared/admin-auth.js";
import { agreementIdPattern, createAgreement, readAgreement, markAgreementSent } from "./_shared/maintenance-agreements-store.mjs";
import { agreementInbox, sendAgreementMail } from "./_shared/maintenance-agreement-mail.mjs";
import { deliveryProvider, hasMailjetCredentials, usesLocalMailHog } from "./_shared/email-delivery.mjs";
import { normalizeAgreementTerms } from "./_shared/maintenance-agreement-content.mjs";

const json = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

const validDate = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

export default async (request) => {
  if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
  const authError = await requireAdmin(request, { checkOrigin: true });
  if (authError) return authError;
  const { id, contactId, startDate, endDate, termsContent } = (await request.json().catch(() => null)) ?? {};
  if (typeof id !== "string" || typeof contactId !== "string"
    || !agreementIdPattern.test(id) || !agreementIdPattern.test(contactId)) {
    return json({ error: "Choose an audience member and preview the agreement." }, 400);
  }
  if (!validDate(startDate) || !validDate(endDate) || endDate < startDate) {
    return json({ error: "Enter valid agreement dates with the end date on or after the start date." }, 400);
  }
  let normalizedTerms;
  try {
    normalizedTerms = normalizeAgreementTerms(termsContent);
  } catch (error) {
    return json({ error: error.message || "Enter valid agreement terms." }, 400);
  }

  try {
    const local = process.env.NETLIFY_DEV === "true";
    const origin = new URL(local ? request.url : process.env.SITE_URL);
    if (!local && origin.protocol !== "https:") throw new Error("Configure an HTTPS site URL.");
    if (!usesLocalMailHog() && !hasMailjetCredentials()) throw new Error("Mailjet is unavailable.");
    const delivery = { recipients: [agreementInbox], provider: deliveryProvider() };
    const clientToken = randomBytes(32).toString("base64url");
    const providerToken = randomBytes(32).toString("base64url");
    const agreement = await createAgreement(
      { id, contactId, startDate, endDate, termsContent: normalizedTerms },
      clientToken,
      providerToken,
    );
    if (!agreement) {
      const existing = await readAgreement(id);
      if (!existing) return json({ error: "Audience member with an email address not found." }, 404);
      return json({ id, sent: false, alreadySent: true, ...delivery });
    }
    delivery.recipients.push(agreement.clientEmail);
    const clientSigningUrl = new URL("/maintenance-agreement/sign/", origin);
    clientSigningUrl.hash = new URLSearchParams({ token: clientToken }).toString();
    const providerSigningUrl = new URL("/maintenance-agreement/sign/", origin);
    providerSigningUrl.hash = new URLSearchParams({ token: providerToken }).toString();
    try {
      await sendAgreementMail(`Sign maintenance agreement with ${agreement.clientName}`,
        `Review and sign the maintenance agreement for ${agreement.clientName}:\n\n${clientSigningUrl}`,
        agreement.clientEmail);
      await sendAgreementMail(`Sign maintenance agreement with ${agreement.clientName}`,
        `Review and sign the maintenance agreement for ${agreement.clientName}:\n\n${providerSigningUrl}`,
        agreementInbox);
      await markAgreementSent(id);
    } catch (error) {
      console.error("Maintenance agreement delivery unconfirmed.", id, error.name);
      return json({ id, sent: false, ...delivery });
    }
    return json({ id, sent: true, ...delivery });
  } catch (error) {
    console.error("Unable to create maintenance agreement.", error.code || error.name);
    return json({ error: "Unable to create the maintenance agreement." }, 500);
  }
};
