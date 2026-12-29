import { readAudience } from "./contact-data.mjs";
import { randomUUID } from "node:crypto";
import {
  deliverEmailMessages, deliveryProvider, hasMailjetCredentials, mailjetAuthorization, usesLocalMailHog,
} from "./email-delivery.mjs";
import {
  armCampaignSchedule, campaignBlob, campaignStore, emptyCampaignState,
  matchesProductionSend, readNeonCampaignState, useNeonCampaigns, writeNeonCampaignState,
} from "./campaign-storage.mjs";

const emailPattern = /^[^\s@,<>]+@[^\s@,<>.]+(?:\.[^\s@,<>.]+)+$/;
const text = (value) => typeof value === "string" ? value.trim() : "";
const unique = (values) => [...new Set(values)];

export class CampaignError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

export const readCampaigns = async () => {
  if (useNeonCampaigns()) return (await readNeonCampaignState()).state;
  return (await campaignStore().get(campaignBlob, { type: "json" })) ?? emptyCampaignState();
};

const update = async (change, scheduledAt) => {
  const useNeon = useNeonCampaigns();
  const blobs = useNeon ? null : campaignStore();
  let scheduleArmed = false;
  for (let attempt = 0; attempt < 5; attempt++) {
    const entry = useNeon
      ? await readNeonCampaignState()
      : await blobs.getWithMetadata(campaignBlob, { type: "json" });
    const state = useNeon ? entry.state : entry?.data ?? emptyCampaignState();
    const result = change(state);
    if (result === undefined) return;
    if (useNeon) {
      if (scheduledAt && !scheduleArmed) {
        scheduleArmed = await armCampaignSchedule(scheduledAt);
        if (!scheduleArmed) break;
      }
      if (await writeNeonCampaignState(state, entry.revision)) return result;
      continue;
    }
    // Netlify Dev's local Blobs server omits ETags on reads.
    if (entry && !entry.etag && process.env.NETLIFY_DEV !== "true") {
      throw new Error("The email store did not return an ETag.");
    }
    const condition = entry?.etag ? { onlyIfMatch: entry.etag } : entry ? {} : { onlyIfNew: true };
    if ((await blobs.setJSON(campaignBlob, state, condition)).modified) return result;
  }
  throw new CampaignError("The email list changed. Please try again.", 409);
};

const checkAddress = (value, label) => {
  if (value && !emailPattern.test(value)) throw new CampaignError(`Enter a valid ${label}.`);
  return value;
};

export const saveEmailSettings = (input) => update((state) => {
  state.settings = {
    fromName: text(input?.fromName),
    fromEmail: checkAddress(text(input?.fromEmail), "From email address"),
    replyToEmail: checkAddress(text(input?.replyToEmail), "Reply-To email address"),
  };
  return state.settings;
});

export { readAudience };

export const audienceTags = (people) => unique(people.flatMap(
  (person) => Array.isArray(person.tags) ? person.tags.map(text).filter(Boolean) : [],
)).sort((a, b) => a.localeCompare(b));

const recipientsFor = (email, people) => {
  const optedOut = new Set(people.filter((person) => person.unsubscribed === true)
    .map((person) => text(person.email).toLowerCase()));
  const tags = new Set(email.tags);
  const addresses = email.recipientMode === "addresses"
    ? email.addresses.split(",").map((address) => address.trim())
    : people.filter((person) => email.recipientMode === "all"
      || (Array.isArray(person.tags) && person.tags.some((tag) => tags.has(text(tag)))))
      .map((person) => text(person.email));

  if (email.recipientMode === "addresses" && addresses.some((address) => address && !emailPattern.test(address))) {
    throw new CampaignError("Check the comma-separated email addresses.");
  }

  return unique(addresses.map((address) => address.toLowerCase())
    .filter((address) => emailPattern.test(address) && !optedOut.has(address)));
};

const recipientFields = (fields) => {
  if (!["all", "tags", "addresses"].includes(fields?.recipientMode)) {
    throw new CampaignError("Choose how to select recipients.");
  }
  return {
    recipientMode: fields.recipientMode,
    tags: Array.isArray(fields.tags) ? unique(fields.tags.map(text).filter(Boolean)) : [],
    addresses: text(fields.addresses),
  };
};

export const countRecipients = async (fields) => recipientsFor(recipientFields(fields), await readAudience()).length;

const findEmail = (state, id, revision) => {
  const email = state.emails.find((record) => record.id === id);
  if (!email) throw new CampaignError("Email not found.", 404);
  if (email.revision !== revision) throw new CampaignError("This email changed. Reload it before editing.", 409);
  return email;
};

const hasStarted = (email) => Boolean(email.delivery?.attemptedAt);

const senderFor = (email, settings) => {
  const fromEmail = checkAddress(text(email.fromEmail), "From email address") || settings.fromEmail;
  const fromName = text(email.fromName) || settings.fromName;
  const replyToEmail = checkAddress(text(email.replyToEmail), "Reply-To email address") || settings.replyToEmail;
  if (!fromEmail || !text(email.subject) || !text(email.html)) {
    throw new CampaignError("Add a From email address, subject, and HTML content before sending.");
  }
  if (!usesLocalMailHog() && !hasMailjetCredentials()) {
    throw new CampaignError("Mailjet credentials are missing.", 503);
  }
  return {
    from: { Email: fromEmail, ...(fromName && { Name: fromName }) },
    replyTo: replyToEmail ? { Email: replyToEmail } : null,
  };
};

export const saveCampaign = (input, people) => {
  const fields = input?.email;
  const action = input?.action;
  if (!["draft", "schedule", "send"].includes(action)) throw new CampaignError("Choose a save or send action.");
  const recipients = recipientFields(fields);

  const id = fields.id || (typeof input.createId === "string" && /^[\da-f-]{36}$/i.test(input.createId)
    ? input.createId
    : randomUUID());
  const scheduledDate = new Date(text(fields.scheduledAt));
  const email = {
    id,
    revision: randomUUID(),
    name: text(fields.name),
    ...recipients,
    fromName: text(fields.fromName),
    fromEmail: checkAddress(text(fields.fromEmail), "From email address"),
    replyToEmail: checkAddress(text(fields.replyToEmail), "Reply-To email address"),
    subject: text(fields.subject),
    html: typeof fields.html === "string" ? fields.html : "",
    scheduledAt: Number.isNaN(scheduledDate.getTime()) ? null : scheduledDate.toISOString(),
    status: "Draft",
  };

  if (!email.name) throw new CampaignError("Enter an email name.");
  if (!fields.id && (!email.subject || !email.html.trim())) {
    throw new CampaignError("Enter a subject and HTML content.");
  }
  if (action === "schedule" && !(scheduledDate.getTime() > Date.now())) {
    throw new CampaignError("Choose a future send date and time.");
  }
  const scheduledAt = action === "send" ? new Date().toISOString() : email.scheduledAt;

  return update((state) => {
    if (!fields.id && state.emails.some((record) => record.id === id)) {
      throw new CampaignError("This email was already saved. Refresh the email list.", 409);
    }
    if (fields.id && hasStarted(findEmail(state, id, fields.revision))) {
      throw new CampaignError("Delivery has already started for this email.", 409);
    }

    if (action !== "draft") {
      if (!recipientsFor(email, people).length) throw new CampaignError("This email has no eligible recipients.");
      email.sender = senderFor(email, state.settings);
      email.status = "Scheduled";
      email.scheduledAt = scheduledAt;
    }

    state.emails = [email, ...state.emails.filter((record) => record.id !== id)];
    return email;
  }, action === "draft" ? null : scheduledAt);
};

export const deleteCampaign = (id, revision) => update((state) => {
  const email = findEmail(state, id, revision);
  if (email.status === "Sent") throw new CampaignError("Sent emails cannot be deleted.", 409);
  if (email.delivery?.inFlight && Date.now() - Date.parse(email.delivery.attemptedAt) < 120000) {
    throw new CampaignError("Delivery is in progress. Try again in a moment.", 409);
  }
  state.emails = state.emails.filter((record) => record.id !== id);
  return true;
});

export async function readCampaignStats(id, { localAdmin = false } = {}) {
  const { emails } = await readCampaigns();
  const email = emails.find((record) => record.id === id && record.status === "Sent");
  if (!email) throw new CampaignError("Sent email not found.", 404);

  return campaignStats(email, localAdmin);
}

export async function readLatestCampaignStats({ localAdmin = false } = {}) {
  const { emails } = await readCampaigns();
  let latest = null;
  let latestTime = -Infinity;
  for (const email of emails) {
    if (email.status !== "Sent") continue;
    const time = Date.parse(email.sentAt);
    if (time > latestTime) {
      latest = email;
      latestTime = time;
    }
  }
  if (!latest) return { email: null };
  const { id, name, sentAt } = latest;
  return { email: { id, name, sentAt }, stats: await campaignStats(latest, localAdmin) };
}

async function campaignStats(email, localAdmin) {
  let productionMatch = false;
  if (localAdmin && usesLocalMailHog()) {
    try {
      productionMatch = await matchesProductionSend(email);
    } catch {
      throw new CampaignError("Unable to verify this send against production. Try again later.", 503);
    }
  }
  const stats = {
    accepted: email.delivery?.accepted ?? null, sent: null, openRate: null, clickRate: null,
    unsubscribed: null, provider: productionMatch ? "Mailjet" : deliveryProvider(), productionMatch,
  };
  if (stats.provider === "MailHog" || !hasMailjetCredentials()) return stats;

  const url = new URL("https://api.mailjet.com/v3/REST/message");
  url.searchParams.set("CustomID", email.id);
  const pageSize = 1000;
  url.searchParams.set("Limit", String(pageSize));
  const signal = AbortSignal.timeout(8000);
  let sent = 0;
  let opened = 0;
  let clicked = 0;
  let unsubscribed = 0;
  let foundMessages = false;
  const headers = { Authorization: mailjetAuthorization() };
  const aggregate = ({ sent: wasSent, opened: wasOpened, clicked: wasClicked }) => {
    if (wasSent || wasOpened || wasClicked) sent++;
    if (wasOpened) opened++;
    if (wasClicked) clicked++;
  };

  try {
    for (let offset = 0; ; offset += pageSize) {
      url.searchParams.set("Offset", String(offset));
      const response = await fetch(url, { headers, signal });
      if (!response.ok) throw new Error(`Mailjet returned HTTP ${response.status}.`);
      // Mailjet message IDs can exceed JavaScript's safe integer range.
      const { Data: messages } = JSON.parse(await response.text(), (key, value, context) =>
        key === "ID" && typeof value === "number" ? context.source : value);
      if (!Array.isArray(messages)) throw new Error("Invalid Mailjet statistics response.");
      foundMessages ||= messages.length > 0;
      const messagesWithHistory = [];
      for (const message of messages) {
        if (["clicked", "spam", "unsub", "unsubscribed"].includes(message.Status)) {
          messagesWithHistory.push(message);
        } else {
          aggregate({ sent: message.Status === "sent", opened: message.Status === "opened" });
        }
      }
      for (let index = 0; index < messagesWithHistory.length; index += 10) {
        const histories = await Promise.all(messagesWithHistory.slice(index, index + 10).map(async (message) => {
          const historyUrl = `https://api.mailjet.com/v3/REST/messagehistory/${encodeURIComponent(message.ID)}`;
          const history = await fetch(historyUrl, { headers, signal });
          if (!history.ok) throw new Error(`Mailjet message history returned HTTP ${history.status}.`);
          const { Data: events } = await history.json();
          return new Set([message.Status, ...events.map((event) => event.EventType)]);
        }));
        for (const events of histories) {
          const optedOut = events.has("unsub") || events.has("unsubscribed");
          if (optedOut) unsubscribed++;
          aggregate({ sent: events.has("sent") || optedOut, opened: events.has("opened"), clicked: events.has("clicked") });
        }
      }
      if (messages.length < pageSize) break;
    }
  } catch (error) {
    console.error("Unable to read Mailjet statistics", email.id, error);
    return stats;
  }

  if (sent) return { ...stats, sent, openRate: opened / sent, clickRate: clicked / sent, unsubscribed };
  return foundMessages ? { ...stats, sent: 0, unsubscribed } : stats;
}

const sendBatch = (email, recipients, trackEngagement = false) => deliverEmailMessages(recipients.map((address) => ({
  From: email.sender.from,
  ...(email.sender.replyTo && { ReplyTo: { Email: email.sender.replyTo.Email } }),
  To: [{ Email: address }],
  Subject: email.subject,
  HTMLPart: email.html,
  CustomID: email.id,
  ...(trackEngagement && { TrackOpens: "enabled", TrackClicks: "enabled" }),
})));

export const sendTestEmail = async (input) => {
  const address = checkAddress(text(input.address), "test recipient email address");
  if (!address) throw new CampaignError("Enter a test recipient email address.");

  const fields = input.email ?? {};
  const { settings } = await readCampaigns();
  const email = {
    id: `test-${randomUUID()}`,
    sender: senderFor(fields, settings),
    subject: `[TEST] ${text(fields.subject)}`,
    html: fields.html,
  };

  let accepted;
  try {
    accepted = await sendBatch(email, [address]);
  } catch (error) {
    console.error("Test email delivery failed", email.id, error);
    throw new CampaignError(`${deliveryProvider()} could not confirm the test send. Check ${deliveryProvider()} before retrying.`, 502);
  }
  if (accepted !== 1) throw new CampaignError(`${deliveryProvider()} did not accept the test email.`, 502);
};

export const deliverDueBatch = async (people, id) => {
  if (!usesLocalMailHog() && !hasMailjetCredentials()) {
    throw new CampaignError("Mailjet credentials are missing.", 503);
  }

  const claimed = await update((state) => {
    const email = state.emails.find((record) => (!id || record.id === id)
      && record.status === "Scheduled" && Date.parse(record.scheduledAt) <= Date.now()
      && !record.delivery?.inFlight && !record.delivery?.error);
    if (!email) return;
    const remaining = email.delivery?.remaining ?? recipientsFor(email, people);
    const optedOut = new Set(people.filter((person) => person.unsubscribed === true)
      .map((person) => text(person.email).toLowerCase()));
    const eligible = remaining.filter((address) => !optedOut.has(address));
    if (!eligible.length) {
      if (email.delivery?.accepted) {
        email.status = "Sent";
        email.sentAt = new Date().toISOString();
        email.delivery.remaining = [];
      } else {
        email.delivery = { error: "No eligible recipients at send time." };
      }
      email.revision = randomUUID();
      return { email, recipients: [] };
    }

    email.delivery = {
      attemptedAt: new Date().toISOString(),
      inFlight: true,
      accepted: email.delivery?.accepted ?? 0,
      remaining: eligible,
    };
    email.revision = randomUUID();
    return { email, recipients: eligible.slice(0, 50) };
  });
  if (!claimed || !claimed.recipients.length) return claimed?.email;

  const { email, recipients } = claimed;
  let accepted = 0;
  let error = "";
  try {
    accepted = await sendBatch(email, recipients, true);
    if (accepted !== recipients.length) error = `${deliveryProvider()} accepted ${accepted} of ${recipients.length} messages in the last batch.`;
  } catch (cause) {
    console.error("Email campaign delivery failed", email.id, cause);
    error = `Delivery could not be confirmed. Check ${deliveryProvider()} before sending again.`;
  }

  return update((state) => {
    const current = findEmail(state, email.id, email.revision);
    const delivery = current.delivery;
    delivery.inFlight = false;
    delivery.accepted += accepted;
    if (error) {
      delivery.error = error;
    } else {
      delivery.remaining = delivery.remaining.slice(recipients.length);
      if (!delivery.remaining.length) {
        current.status = "Sent";
        current.sentAt = new Date().toISOString();
      }
    }
    current.revision = randomUUID();
    return current;
  });
};

export const publicCampaign = ({ sender, delivery, replyToName, ...email }) => ({
  ...email,
  ...(delivery?.attemptedAt && sender && {
    fromName: sender.from.Name ?? "",
    fromEmail: sender.from.Email,
    replyToEmail: sender.replyTo?.Email ?? "",
  }),
  deliveryStarted: Boolean(delivery?.attemptedAt),
  deliveryNote: delivery?.error || (delivery?.inFlight
    ? Date.now() - Date.parse(delivery.attemptedAt) < 120000
      ? "Sending…"
      : `Delivery could not be confirmed. Check ${deliveryProvider()} before sending again.`
    : email.status === "Scheduled" && delivery?.accepted
      ? `${delivery.accepted} accepted so far. More recipients are queued.`
      : ""),
  canDelete: email.status !== "Sent"
    && (!delivery?.inFlight || Date.now() - Date.parse(delivery.attemptedAt) >= 120000),
});
