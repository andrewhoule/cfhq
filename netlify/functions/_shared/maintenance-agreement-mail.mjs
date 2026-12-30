import { agreementPdfToken } from "./maintenance-agreements-store.mjs";
import { brandedEmail, escapeHtml } from "../../../src/admin/emails/email-layout.mjs";
import { adminConfirmation, agreementButton, agreementInvitation, agreementUpdate, completedAgreement } from "../../../src/admin/emails/agreement-invitation.mjs";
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

export const sendActivityAlert = (subject, message, action, url) => deliver(agreementInbox, {
  Subject: subject,
  TextPart: `${message}\n\n${action}\n${url}`,
  HTMLPart: `<p style="margin:0">${escapeHtml(message)}</p>${agreementButton(url, action)}`,
  TrackClicks: "disabled",
  TrackOpens: "disabled",
});

export const agreementOrigin = requestUrl => {
  const local = process.env.NETLIFY_DEV === "true";
  // SITE_URL belongs to the public website. Agreement routes live on HQ.
  const origin = new URL(local ? requestUrl : process.env.URL || "https://hq.craftandfunction.com");
  if (!local && origin.protocol !== "https:") throw new Error("Configure an HTTPS site URL.");
  return origin;
};

// The client receipt stays separate from the retryable admin mail queue.
export const sendClientReceipt = async (agreement, requestUrl) => {
  const origin = agreementOrigin(requestUrl);
  const pdf = new URL("/.netlify/functions/maintenance-agreement-pdf", origin);
  pdf.searchParams.set("token", agreementPdfToken(agreement));
  await deliver(agreement.clientEmail, completedAgreement(agreement, pdf));
};

export const sendAdminConfirmation = (agreement, origin) => {
  const url = new URL("/maintenance-agreements/detail/", origin);
  url.searchParams.set("id", agreement.id);
  return deliver(agreementInbox, adminConfirmation(agreement, url));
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
