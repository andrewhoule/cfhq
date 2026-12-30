import { escapeHtml } from "./email-layout.mjs";

const dateFormat = new Intl.DateTimeFormat("en-US", { dateStyle: "long", timeZone: "UTC" });
const formatDate = date => dateFormat.format(new Date(`${date}T00:00:00Z`));

export const agreementButton = (signingUrl, action) => `<table role="presentation" cellpadding="0" cellspacing="0" border="0">
    <tr><td style="padding-top:16px">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0">
        <tr><td bgcolor="#15803d" style="background-color:#15803d;border-radius:8px;mso-padding-alt:12px 20px">
          <a href="${escapeHtml(signingUrl)}" style="display:inline-block;padding:12px 20px;color:#ffffff;font-weight:bold;text-decoration:none">${escapeHtml(action)}</a>
        </td></tr>
      </table>
    </td></tr>
  </table>`;

export function adminConfirmation(agreement, url) {
  const title = agreement.title || "Maintenance Agreement";
  const action = "View the Agreement";
  return {
    Subject: `Maintenance agreement fully signed: ${agreement.clientName}`,
    TextPart: `${title} for ${agreement.clientName} has been signed by both parties.\n\n${action}\n${url}`,
    HTMLPart: `<p style="margin:0"><strong>${escapeHtml(title)}</strong> for <strong>${escapeHtml(agreement.clientName)}</strong> has been signed by both parties.</p>
      ${agreementButton(url, action)}`,
  };
}

export function agreementUpdate(agreement, signingUrl) {
  const message = `${agreement.clientName} has signed the ${agreement.title || "Maintenance Agreement"}`;
  const action = "Sign The Agreement";
  return {
    Subject: `Maintenance agreement update: ${agreement.clientName}`,
    TextPart: `${message}.\n\n${action}\n${signingUrl}`,
    HTMLPart: `<p style="margin:0"><strong>${escapeHtml(agreement.clientName)}</strong> has signed the <strong>${escapeHtml(agreement.title || "Maintenance Agreement")}</strong>.</p>
      ${agreementButton(signingUrl, action)}`,
    TrackClicks: "disabled",
    TrackOpens: "disabled",
  };
}

export function agreementInvitation(agreement, signingUrl, signer) {
  const provider = signer === "provider";
  const firstName = agreement.firstName?.trim();
  const organization = agreement.organization?.trim() || agreement.clientName?.trim();
  const greeting = provider ? "" : firstName ? `Hi ${firstName},` : "Hello,";
  const dates = `${formatDate(agreement.startDate)} through ${formatDate(agreement.endDate)}`;
  const message = (period, recipient) => provider
    ? `Here is the maintenance agreement for ${recipient}, covering ${period}.`
    : `Your maintenance agreement for ${period} is ready for review. Please take a moment to read through it and add your signature.`;
  const reply = provider ? "" : "If you have any questions, simply reply to this email. I'm happy to help.";
  const closing = provider ? "" : "Thanks,\nAndrew Houle\nCraft and Function";
  const action = "Review & Sign Agreement";

  return {
    Subject: provider
      ? `Sign Maintenance Agreement with ${agreement.clientName}`
      : "Your Maintenance Agreement with Craft and Function",
    TextPart: [
      greeting,
      message(dates, organization),
      `${action}\n${signingUrl}`,
      reply,
      closing,
    ].filter(Boolean).join("\n\n"),
    HTMLPart: `${greeting ? `<p style="margin:0 0 16px">${escapeHtml(greeting)}</p>` : ""}
      <p style="margin:0">${message(`<strong>${dates}</strong>`, `<strong>${escapeHtml(organization)}</strong>`)}</p>
      ${agreementButton(signingUrl, action)}
      ${reply ? `<p style="margin:22px 0 0">${escapeHtml(reply)}</p>` : ""}
      ${closing ? `<p style="margin:16px 0 0">${closing.replaceAll("\n", "<br>")}</p>` : ""}`,
    TrackClicks: "disabled",
    TrackOpens: "disabled",
  };
}

export function completedAgreement(agreement, url) {
  const title = agreement.title || "Maintenance Agreement";
  const name = agreement.firstName?.trim();
  const greeting = name ? `Hi ${name},` : "Hello,";
  const thanks = "Thanks for trusting me to take care of your website!";
  const message = heading => `We’ve both signed the ${heading}. You can download a copy for your records below.`;
  const action = "Download Signed Agreement (PDF)";
  const reply = "If you have any questions, just reply to this email. I’m happy to help.";
  return {
    Subject: "Your signed maintenance agreement is ready",
    TextPart: [greeting, thanks, message(title), `${action}\n${url}`, reply, "Thanks again,\nAndrew"].join("\n\n"),
    HTMLPart: `<p style="margin:0 0 16px">${escapeHtml(greeting)}</p>
      <p>${thanks}</p>
      <p style="margin:0">${message(`<strong>${escapeHtml(title)}</strong>`)}</p>
      ${agreementButton(url, action)}
      <p style="margin:22px 0 0">${reply}</p>
      <p style="margin:16px 0 0">Thanks again,<br>Andrew</p>`,
    TrackClicks: "disabled",
    TrackOpens: "disabled",
  };
}
