import { deliverEmailMessage } from "./email-delivery.mjs";

export const agreementInbox = "andrew@craftandfunction.com";

export const sendAgreementMail = (subject, message, recipient = agreementInbox) => deliverEmailMessage({
  From: { Email: agreementInbox, Name: "Craft and Function" },
  To: [{ Email: recipient }],
  Subject: subject,
  TextPart: message,
});
