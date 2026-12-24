import nodemailer from "nodemailer";

export const usesLocalMailHog = () => process.env.NETLIFY_DEV === "true"
  || (!process.env.NETLIFY && !process.env.CONTEXT
    && !process.env.AWS_LAMBDA_FUNCTION_NAME && !process.env.LAMBDA_TASK_ROOT
    && process.env.NODE_ENV !== "production");

export const deliveryProvider = () => usesLocalMailHog() ? "MailHog" : "Mailjet";
export const hasMailjetCredentials = () => Boolean(process.env.MAILJET_API_KEY && process.env.MAILJET_SECRET_KEY);
export const mailjetAuthorization = () =>
  `Basic ${Buffer.from(`${process.env.MAILJET_API_KEY}:${process.env.MAILJET_SECRET_KEY}`).toString("base64")}`;

const smtpAddress = ({ Email, Name }) => ({ address: Email, name: Name || "" });

async function sendSmtp(messages, local) {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, MAILHOG_SMTP_PORT } = process.env;
  const transport = nodemailer.createTransport({
    host: local ? "127.0.0.1" : SMTP_HOST || "127.0.0.1",
    port: Number(local ? MAILHOG_SMTP_PORT || 1026 : SMTP_PORT || 1025),
    secure: false,
    auth: !local && SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASS } : undefined,
    connectionTimeout: 3000,
    greetingTimeout: 3000,
    socketTimeout: 8000,
  });
  let accepted = 0;
  for (const message of messages) {
    try {
      const result = await transport.sendMail({
        from: smtpAddress(message.From),
        replyTo: message.ReplyTo && smtpAddress(message.ReplyTo),
        to: message.To.map(smtpAddress),
        subject: message.Subject,
        html: message.HTMLPart,
        attachments: message.InlinedAttachments?.map(file => ({
          filename: file.Filename,
          contentType: file.ContentType,
          cid: file.ContentID,
          content: Buffer.from(file.Base64Content, "base64"),
        })),
        text: message.TextPart,
      });
      if (result.accepted.length === message.To.length) accepted++;
    } catch (error) {
      if (!accepted) throw new Error(local ? "MailHog is unavailable." : "SMTP delivery failed.", { cause: error });
      break;
    }
  }
  return accepted;
}

export async function deliverEmailMessages(messages, { allowConfiguredSmtp = false } = {}) {
  const local = usesLocalMailHog();
  if (local || (allowConfiguredSmtp && process.env.EMAIL_TRANSPORT?.toLowerCase() === "smtp")) {
    return sendSmtp(messages, local);
  }

  if (!hasMailjetCredentials()) throw new Error("Missing Mailjet API credentials.");
  const response = await fetch("https://api.mailjet.com/v3.1/send", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: mailjetAuthorization() },
    signal: AbortSignal.timeout(8000),
    body: JSON.stringify({ Messages: messages }),
  });
  if (!response.ok) {
    throw Object.assign(new Error(`Mailjet returned HTTP ${response.status}.`), {
      code: `MAILJET_HTTP_${response.status}`,
    });
  }
  const data = await response.json();
  if (!Array.isArray(data.Messages) || data.Messages.length !== messages.length) {
    throw new Error("Mailjet returned an incomplete delivery response.");
  }
  for (const message of data.Messages) {
    if (message.Status !== "success") {
      // Avoid logging recipient addresses, signing links or the message body.
      console.error("Mailjet rejected a message.", message.Errors?.map(error => error.ErrorCode));
    }
  }
  return data.Messages.filter((message) => message.Status === "success").length;
}

export async function deliverEmailMessage(message, options) {
  if (await deliverEmailMessages([message], options) !== 1) throw new Error("Email delivery was not confirmed.");
}
