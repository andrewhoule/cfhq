import { randomBytes } from "node:crypto";
import { requireAdmin } from "./_shared/admin-auth.js";
import { agreementIdPattern, createAgreement, readAgreement, markAgreementSent } from "./_shared/maintenance-agreements-store.mjs";
import { agreementOrigin, agreementInbox, sendClientInvitation, sendProviderInvitation } from "./_shared/maintenance-agreement-mail.mjs";
import { deliveryProvider, hasMailjetCredentials, usesLocalMailHog } from "./_shared/email-delivery.mjs";
import { normalizeAgreementTerms, normalizeAgreementTitle } from "./_shared/maintenance-agreement-content.mjs";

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
  const { id, title, contactId, startDate, endDate, termsContent } = (await request.json().catch(() => null)) ?? {};
  if (typeof id !== "string" || typeof contactId !== "string"
    || !agreementIdPattern.test(id) || !agreementIdPattern.test(contactId)) {
    return json({ error: "Choose an audience member and preview the agreement." }, 400);
  }
  if (!validDate(startDate) || !validDate(endDate) || endDate < startDate) {
    return json({ error: "Enter valid agreement dates with the end date on or after the start date." }, 400);
  }
  let normalizedTitle;
  let normalizedTerms;
  try {
    normalizedTitle = normalizeAgreementTitle(title);
    normalizedTerms = normalizeAgreementTerms(termsContent);
  } catch (error) {
    return json({ error: error.message || "Enter valid agreement terms." }, 400);
  }

  try {
    const origin = agreementOrigin(request.url);
    if (!usesLocalMailHog() && !hasMailjetCredentials()) throw new Error("Mailjet is unavailable.");
    const delivery = { recipients: [agreementInbox], provider: deliveryProvider() };
    const clientToken = randomBytes(32).toString("base64url");
    const providerToken = randomBytes(32).toString("base64url");
    const agreement = await createAgreement(
      { id, title: normalizedTitle, contactId, startDate, endDate, termsContent: normalizedTerms },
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
    let stage = "client";
    try {
      await sendClientInvitation(agreement, clientSigningUrl);
      stage = "record";
      await markAgreementSent(id);
      stage = "provider";
      await sendProviderInvitation(agreement, providerSigningUrl);
    } catch (error) {
      console.error("Maintenance agreement delivery unconfirmed.", id, stage, error.code || error.name);
      const warnings = {
        client: "Agreement saved. We couldn’t confirm the client email. Your invitation wasn’t sent. Check with the client before resending.",
        record: "The email service accepted the client invitation, but we couldn’t record the sent date. You can sign from the agreement page.",
        provider: "The email service accepted the client invitation. We couldn’t confirm your invitation. You can sign from the agreement page.",
      };
      if (usesLocalMailHog()) {
        warnings.client = "Agreement saved locally. Check MailHog for the client invitation. If missing, run npm run mailhog and choose Resend To Client on the saved agreement.";
        warnings.provider = "MailHog accepted the client invitation. Your own invitation was unconfirmed. You can sign on the agreement page.";
      }
      return json({ id, sent: false, warning: warnings[stage], ...delivery });
    }
    return json({ id, sent: true, ...delivery });
  } catch (error) {
    console.error("Unable to create maintenance agreement.", error.code || error.name);
    return json({ error: "Unable to create the maintenance agreement." }, 500);
  }
};
