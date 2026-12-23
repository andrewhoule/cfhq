import assert from "node:assert/strict";
import test from "node:test";
import nodemailer from "nodemailer";
import { agreementReminder } from "../src/admin/emails/agreement-reminder.mjs";
import { agreementInbox, sendAgreementMail, sendClientInvitation, sendProviderInvitation, sendProviderUpdate, notifyAgreementSignature } from "../netlify/functions/_shared/maintenance-agreement-mail.mjs";

test("signing invitations use each signer's own link and a plain-text alternative", async t => {
  const original = process.env;
  process.env = { ...original, NETLIFY_DEV: "true" };
  t.after(() => { process.env = original; });
  const messages = [];
  t.mock.method(nodemailer, "createTransport", () => ({
    sendMail: async message => {
      messages.push(message);
      return { accepted: message.to };
    },
  }));
  const agreement = {
    firstName: "Jeff", clientName: "Jeff Andrews", clientEmail: "jeff@example.com",
    startDate: "2026-12-23", endDate: "2027-12-23",
  };
  const link = "https://example.com/maintenance-agreement/sign/#token=";
  await sendClientInvitation(agreement, new URL(link + "client"));
  await sendProviderInvitation(agreement, new URL(link + "provider"));
  const [client, provider] = messages;
  assert.equal(client.to[0].address, agreement.clientEmail);
  assert.equal(provider.to[0].address, agreementInbox);
  assert.equal(client.subject, "Your Maintenance Agreement with Craft and Function");
  const dates = "December 23, 2026 through December 23, 2027";
  const message = `Your maintenance agreement for ${dates} is ready for review. Please take a moment to read through it and add your signature.`;
  const reply = "If you have any questions, simply reply to this email. I'm happy to help.";
  assert.equal(client.text, `Hi Jeff,\n\n${message}\n\nReview & Sign Agreement\n${link}client\n\n${reply}\n\nThanks,\nAndrew Houle\nCraft and Function`);
  assert.match(client.html, /Hi Jeff,/);
  assert.ok(client.html.includes(message.replace(dates, `<strong>${dates}</strong>`)));
  assert.match(client.html, />Review &amp; Sign Agreement<\/a>/);
  assert.match(client.html, /simply reply to this email/);
  assert.match(client.html, /Thanks,<br>Andrew Houle<br>Craft and Function/);
  assert.match(provider.html, /Review &amp; Sign Agreement/);
  assert.doesNotMatch(provider.html, /Hi Andrew,|Thanks,/);
  assert.equal(provider.text, `Here is the maintenance agreement for Jeff Andrews, covering December 23, 2026 through December 23, 2027.\n\nReview & Sign Agreement\n${link}provider`);
  for (const [message, signer] of [[client, "client"], [provider, "provider"]]) {
    assert.ok(message.html.includes(`<strong>${dates}</strong>`));
    assert.ok(message.text.includes(link + signer));
    assert.ok(message.html.includes(`href="${link + signer}"`));
    assert.equal(message.html.split("#token=").length, 2);
    assert.equal(message.text.split("#token=").length, 2);
    assert.doesNotMatch(message.html.replace(/<[^>]*>/g, ""), /https?:/);
    assert.match(message.html, /bgcolor="#15803d"/);
    for (const part of [message.html, message.text]) {
      assert.match(part, /December 23, 2026 through December 23, 2027/);
    }
  }
  await sendClientInvitation({ ...agreement, firstName: null }, link + "client");
  assert.match(messages[2].html, /Hello,/);
  await sendClientInvitation({ ...agreement, firstName: "A & <B>" }, link + "client");
  assert.match(messages[3].html, /Hi A &amp; &lt;B&gt;,/);
  await sendAgreementMail("Signed", "Signed by A & <B>");
  assert.match(messages[4].html, /Signed by A &amp; &lt;B&gt;/);
  assert.equal(messages[4].text, "Signed by A & <B>");
  await sendProviderInvitation({ ...agreement, organization: "  A & B  " }, link + "provider");
  assert.match(messages[5].html, /for <strong>A &amp; B<\/strong>, covering <strong>December 23, 2026 through December 23, 2027<\/strong>/);
  assert.match(messages[5].text, /^Here is the maintenance agreement for A & B, covering/);
  await sendProviderUpdate({ id: "abc", clientName: "A & B", title: "Care <Plus>" }, "https://example.com");
  const update = messages[6];
  assert.equal(update.to[0].address, agreementInbox);
  assert.equal(update.subject, "Maintenance agreement update: A & B");
  assert.ok(update.html.includes("<strong>A &amp; B</strong> has signed the <strong>Care &lt;Plus&gt;</strong>."));
  assert.match(update.html, />Sign The Agreement<\/a>/);
  const url = "https://example.com/maintenance-agreements/detail/?id=abc";
  assert.ok(update.html.includes(`href="${url}"`));
  assert.equal(update.text, `A & B has signed the Care <Plus>.\n\nSign The Agreement\n${url}`);
  process.env.AGREEMENT_SIGNING_TOKEN_KEY = "ab".repeat(32);
  const providerSigned = { ...agreement, deliveryStatus: "sent", providerSignature: "Andrew Houle" };
  const beforeSignature = messages.length;
  await notifyAgreementSignature(providerSigned, "https://example.com");
  assert.equal(messages.length, beforeSignature);
  await notifyAgreementSignature({
    providerSignature: "Andrew Houle", deliveryStatus: "signed",
    ...agreement, title: "Care & Support", id: "00000000-0000-4000-8000-000000000001",
    signedAt: "2026-12-23T12:00:00Z",
  }, "https://example.com");
  const [receipt, admin] = messages.slice(-2);
  assert.equal(receipt.to[0].address, agreement.clientEmail);
  assert.match(receipt.html, /Hi Jeff,/);
  assert.match(receipt.html, /<strong>Care &amp; Support<\/strong>/);
  const download = receipt.text.split("\n").find(line => line.startsWith("https://"));
  assert.equal(new URL(download).pathname, "/.netlify/functions/maintenance-agreement-pdf");
  assert.ok(receipt.html.includes(`href="${download}"`));
  assert.doesNotMatch(receipt.html, /maintenance-agreements\/detail/);
  assert.equal(admin.to[0].address, agreementInbox);
  assert.match(admin.html, /View the Agreement/);
  assert.doesNotMatch(admin.html, /maintenance-agreement-pdf/);
  for (const message of messages) {
    assert.ok(message.html.includes('href="https://craftandfunction.com"'));
    assert.ok(message.html.includes('bgcolor="#ffffff"'));
    assert.ok(message.html.includes('var(--color--khaki)'));
    assert.equal(message.attachments, undefined);
    assert.ok(message.html.includes('src="http://localhost:8890/admin/img/email-logo.png"'));
    assert.doesNotMatch(message.html, /src="cid:/);
  }
});

test("agreement reminders include the shared header and escaped contact details", t => {
  const original = process.env;
  process.env = { ...original, NODE_ENV: "production", NETLIFY_DEV: "false" };
  t.after(() => { process.env = original; });
  const end = "2027-01-22";
  const message = agreementReminder([{ firstName: "A & B", maintenanceAgreementEndsOn: end }], end, 30);
  assert.match(message.HTMLPart, /A &amp; B/);
  assert.match(message.HTMLPart, /January 22, 2027/);
  assert.ok(message.HTMLPart.includes(`src="cid:${message.InlinedAttachments[0].ContentID}"`));
});
