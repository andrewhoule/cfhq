import { agreementPdfToken } from "./maintenance-agreements-store.mjs";
import { brandedEmail, escapeHtml } from "../../../src/admin/emails/email-layout.mjs";
import { agreementInvitation, agreementUpdate, completedAgreement } from "../../../src/admin/emails/agreement-invitation.mjs";
import { deliverEmailMessage } from "./email-delivery.mjs";

export const agreementInbox = "andrew@craftandfunction.com";

const deliver = (recipient, content) => deliverEmailMessage({
  From: { Email: agreementInbox, Name: "Craft and Function" },
  To: [{ Email: recipient }],
  ...content,
  ...brandedEmail(content.HTMLPart ?? `<p>${escapeHtml(content.TextPart)}</p>`),
});

export const sendAgreementMail = (subject, message, recipient = agreementInbox) =>
  deliver(recipient, { Subject: subject, TextPart: message });

export const agreementOrigin = requestUrl => {
  const local = process.env.NETLIFY_DEV === "true";
  // SITE_URL belongs to the public website. Agreement routes live on HQ.
  const origin = new URL(local ? requestUrl : process.env.URL || "https://hq.craftandfunction.com");
  if (!local && origin.protocol !== "https:") throw new Error("Configure an HTTPS site URL.");
  return origin;
};

export const notifyAgreementSignature = async (agreement, requestUrl) => {
  try {
    if (agreement.deliveryStatus === "signed") {
      await sendFullySignedNotices(agreement, requestUrl);
    } else if (agreement.clientSignature) {
      await sendProviderUpdate(agreement, agreementOrigin(requestUrl));
    }
  } catch (error) {
    console.error("Maintenance agreement signature notification unconfirmed.", error.name);
  }
};

export const sendFullySignedNotices = async (agreement, requestUrl) => {
  const origin = agreementOrigin(requestUrl);
  const pdf = new URL("/.netlify/functions/maintenance-agreement-pdf", origin);
  pdf.searchParams.set("token", agreementPdfToken(agreement));
  await Promise.all([
    deliver(agreement.clientEmail, completedAgreement(agreement, pdf)),
    sendAdminConfirmation(agreement, origin),
  ]);
};

const sendAdminConfirmation = (agreement, origin) => {
  const title = agreement.title || "Maintenance Agreement";
  const message = `${title} for ${agreement.clientName} has been signed by both parties.`;
  const content = {
    Subject: `Maintenance agreement fully signed: ${agreement.clientName}`,
    TextPart: message,
    HTMLPart: `<p><strong>${escapeHtml(title)}</strong> for <strong>${escapeHtml(agreement.clientName)}</strong> has been signed by both parties.</p>`,
  };
  const url = new URL("/maintenance-agreements/detail/", origin);
  url.searchParams.set("id", agreement.id);
  content.TextPart += `\n\nView the Agreement\n${url}`;
  content.HTMLPart += `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#15803d" style="background-color:#15803d;border-radius:8px;mso-padding-alt:12px 20px"><a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 20px;color:#ffffff;font-weight:bold;text-decoration:none">View the Agreement</a></td></tr></table>`;
  return deliver(agreementInbox, content);
};

export const sendClientInvitation = (agreement, url) =>
  deliver(agreement.clientEmail, agreementInvitation(agreement, url, "client"));

export const sendProviderInvitation = (agreement, url) =>
  deliver(agreementInbox, agreementInvitation(agreement, url, "provider"));

export const sendProviderUpdate = (agreement, origin) => {
  const url = new URL("/maintenance-agreements/detail/", origin);
  url.searchParams.set("id", agreement.id);
  return deliver(agreementInbox, agreementUpdate(agreement, url));
};
