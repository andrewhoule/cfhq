import { requireAdmin } from "./_shared/admin-auth.js";
import { agreementIdPattern, deleteAgreement, getOrIssueClientSigningToken, listAgreements, markAgreementSent, readAgreement, saveAgreementDraft, signAgreementAsProvider } from "./_shared/maintenance-agreements-store.mjs";
import { normalizeAgreementTerms, normalizeAgreementTitle } from "./_shared/maintenance-agreement-content.mjs";
import { sendClientInvitation, notifyAgreementSignature } from "./_shared/maintenance-agreement-mail.mjs";
import { deliveryProvider, hasMailjetCredentials, usesLocalMailHog } from "./_shared/email-delivery.mjs";

const json = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export default async (request) => {
  if (!new Set(["GET", "POST", "DELETE"]).has(request.method)) {
    return new Response(null, { status: 405, headers: { Allow: "GET, POST, DELETE" } });
  }
  const authError = await requireAdmin(request, { checkOrigin: request.method !== "GET" });
  if (authError) return authError;

  let postAction;
  try {
    if (request.method === "POST") {
      const input = (await request.json().catch(() => null)) ?? {};
      postAction = input.action;
      if (input.action === "sign-provider") {
        if (typeof input.id !== "string" || !agreementIdPattern.test(input.id)) {
          return json({ error: "Invalid agreement ID." }, 400);
        }
        const agreement = await signAgreementAsProvider(input.id);
        if (agreement) await notifyAgreementSignature(agreement, request.url);
        return agreement ? json({ signed: true, agreement })
          : json({ error: "This agreement is a draft, already signed, or no longer available to sign." }, 409);
      }
      if (["resend-client", "copy-client-link"].includes(input.action)) {
        if (typeof input.id !== "string" || !agreementIdPattern.test(input.id)) {
          return json({ error: "Invalid agreement ID." }, 400);
        }
        const local = process.env.NETLIFY_DEV === "true";
        const origin = new URL(local ? request.url : process.env.SITE_URL);
        if (!local && origin.protocol !== "https:") throw new Error("Configure an HTTPS site URL.");
        if (input.action === "resend-client" && !usesLocalMailHog() && !hasMailjetCredentials()) {
          return json({ error: "Mailjet is unavailable." }, 503);
        }
        const agreement = await getOrIssueClientSigningToken(input.id);
        if (!agreement) return json({ error: "The client has already signed, or this agreement is no longer available." }, 409);
        const signingUrl = new URL("/maintenance-agreement/sign/", origin);
        signingUrl.hash = new URLSearchParams({ token: agreement.clientToken }).toString();

        if (input.action === "copy-client-link") {
          return json({ link: String(signingUrl), recipient: agreement.clientEmail, replaced: agreement.replaced });
        }
        try {
          await sendClientInvitation(agreement, signingUrl);
          await markAgreementSent(input.id);
        } catch (error) {
          console.error("Client agreement resend unconfirmed.", input.id, error.name);
          return json({ error: `${deliveryProvider()} did not confirm the client signing email.` }, 502);
        }
        return json({ sent: true, recipient: agreement.clientEmail, provider: deliveryProvider(), replaced: agreement.replaced });
      }

      const { id, title, contactId, startDate, endDate, termsContent } = input;
      if (typeof id !== "string" || typeof contactId !== "string"
        || !agreementIdPattern.test(id) || !agreementIdPattern.test(contactId)) {
        return json({ error: "Choose a contact to save this draft." }, 400);
      }
      const validDate = (value) => {
        if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return false;
        const parsed = new Date(`${value}T00:00:00Z`);
        return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
      };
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

      let agreement;
      try {
        agreement = await saveAgreementDraft({ id, title: normalizedTitle, contactId, startDate, endDate, termsContent: normalizedTerms });
      } catch (error) {
        if (error.code === "42703") {
          return json({ error: "Check that agreement migrations 004 and 012 are applied on this Neon branch." }, 503);
        }
        if (error.code === "23514") {
          return json({ error: "Agreement drafts are not enabled on this Neon branch. Apply database migration 005 and retry." }, 503);
        }
        throw error;
      }
      if (!agreement) {
        const existing = await readAgreement(id);
        return existing
          ? json({ error: "Only unsent drafts can be edited." }, 409)
          : json({ error: "Contact with an email address not found." }, 404);
      }
      return json({ id: agreement.id, saved: true });
    }

    if (request.method === "DELETE") {
      const { id } = (await request.json().catch(() => null)) ?? {};
      if (typeof id !== "string" || !agreementIdPattern.test(id)) {
        return json({ error: "Invalid agreement ID." }, 400);
      }
      const deleted = await deleteAgreement(id);
      return deleted ? json({ id: deleted.id, deleted: true }) : json({ error: "Maintenance agreement not found." }, 404);
    }

    const id = new URL(request.url).searchParams.get("id");
    if (id === null) return json(await listAgreements());
    if (!agreementIdPattern.test(id)) return json({ error: "Invalid agreement ID." }, 400);
    const agreement = await readAgreement(id);
    return agreement ? json(agreement) : json({ error: "Maintenance agreement not found." }, 404);
  } catch (error) {
    console.error("Unable to process maintenance agreements.", error.code || error.name);
    if (postAction === "copy-client-link" || postAction === "resend-client") {
      if (error.code === "AGREEMENT_SIGNING_KEY_INVALID") {
        return json({ error: "The agreement signing key is missing or invalid. Check the server configuration and restart it." }, 503);
      }
      if (error.code === "42703") {
        return json({ error: "Reusable client links require agreement database migration 007." }, 503);
      }
      return json({ error: postAction === "copy-client-link"
        ? "Unable to prepare the client signing link."
        : "Unable to resend the client signing email." }, 500);
    }
    return json({
      error: postAction === "sign-provider" ? "Unable to sign the agreement."
        : request.method === "POST" ? "Unable to save the agreement draft."
        : request.method === "DELETE" ? "Unable to delete the agreement."
          : "Unable to load maintenance agreements.",
    }, 500);
  }
};
