import { deliverEmailMessage } from "./_shared/email-delivery.mjs";

const requiredEnv = ["SITE_URL"];
const missingEnv = requiredEnv.filter((key) => !process.env[key]);

const siteUrl = process.env.SITE_URL;

const emailFrom = "andrew@craftandfunction.com";
const emailFromName = "Andrew From Craft and Function";
const notifyTo = "andrew@craftandfunction.com";

const htmlResponse = (message) => `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Unsubscribe</title>
  <style>
    body { font-family: Arial, sans-serif; background: #f5f5f5; padding: 40px; }
    .card { max-width: 520px; margin: 0 auto; background: #fff; padding: 24px; border-radius: 12px; box-shadow: 0 10px 24px rgba(0,0,0,0.08); }
    a { color: #1a73e8; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Unsubscribe</h1>
    <p>${message}</p>
    <p><a href="${siteUrl}">Return to site</a></p>
  </div>
</body>
</html>`;

const sendNotifyEmail = (subject, html) => deliverEmailMessage({
  From: { Email: emailFrom, Name: emailFromName },
  ReplyTo: { Email: emailFrom },
  To: [{ Email: notifyTo }],
  Subject: subject,
  HTMLPart: html,
}, { allowConfiguredSmtp: true });

export const handler = async (event) => {
  if (missingEnv.length) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "text/plain" },
      body: `Missing required env vars: ${missingEnv.join(", ")}`,
    };
  }

  const email = String(event.queryStringParameters?.email || "").trim();

  if (!email) {
    return {
      statusCode: 400,
      headers: { "Content-Type": "text/html" },
      body: htmlResponse("Invalid unsubscribe link."),
    };
  }

  try {
    const subject = `Unsubscribe request: ${email}`;
    const html = `<p>${email} requested to unsubscribe.</p>`;
    await sendNotifyEmail(subject, html);
  } catch (error) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "text/html" },
      body: htmlResponse("Something went wrong. Please try again later."),
    };
  }

  return {
    statusCode: 200,
    headers: { "Content-Type": "text/html" },
    body: htmlResponse("You have been unsubscribed."),
  };
};
