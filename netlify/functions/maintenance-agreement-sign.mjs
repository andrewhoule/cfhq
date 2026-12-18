import { sameOrigin } from "./_shared/admin-auth.js";
import { readSignableAgreement, signAgreement, signingTokenPattern } from "./_shared/maintenance-agreements-store.mjs";
import { agreementInbox, sendAgreementMail } from "./_shared/maintenance-agreement-mail.mjs";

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
    try {
      const message = agreement.deliveryStatus === "signed"
        ? `The maintenance agreement for ${agreement.clientName} has been signed by both parties.`
        : `${agreement.clientSignature ? agreement.clientName : "Andrew Houle"} has signed the maintenance agreement for ${agreement.clientName}. Please use the signing link previously emailed to you to complete your signature.`;
      const recipients = agreement.deliveryStatus === "signed"
        ? [agreement.clientEmail, agreementInbox]
        : [agreement.providerSignature ? agreement.clientEmail : agreementInbox];
      await Promise.all(recipients.map((recipient) => sendAgreementMail(
        agreement.deliveryStatus === "signed"
          ? `Maintenance agreement fully signed: ${agreement.clientName}`
          : `Maintenance agreement update: ${agreement.clientName}`,
        message,
        recipient,
      )));
    } catch (error) {
      console.error("Maintenance agreement signature notification unconfirmed.", error.name);
    }
    return json({ signed: true, agreement });
  } catch (error) {
    console.error("Unable to access maintenance agreement.", error.code || error.name);
    return json({ error: "Unable to process the maintenance agreement." }, 500);
  }
};
