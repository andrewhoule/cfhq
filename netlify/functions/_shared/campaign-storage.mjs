import { randomUUID } from "node:crypto";
import { getStore } from "@netlify/blobs";
import { neon } from "@neondatabase/serverless";

export const useNeonCampaigns = () => process.env.EMAIL_CAMPAIGN_STORAGE === "neon";
export const campaignsPaused = () => process.env.EMAIL_CAMPAIGN_STORAGE === "migrate";
export const campaignBlob = "campaigns";
export const campaignStore = (options) => getStore({ ...options, name: "admin-emails", consistency: "strong" });

const scheduleKey = "next-send";
const schedulingWindowMs = 2 * 60 * 1000;
const reconciliationIntervalMs = 60 * 60 * 1000;

export const emptyCampaignState = () => ({
  settings: { fromName: "", fromEmail: "", replyToEmail: "" },
  emails: [],
});

const database = () => {
  const { DATABASE_URL, NETLIFY_DEV, NEON_BRANCH } = process.env;
  if (!DATABASE_URL || (NETLIFY_DEV === "true" && NEON_BRANCH !== "development")) {
    throw new Error("Set up the Neon database for this environment before using campaigns.");
  }
  return neon(DATABASE_URL);
};

export function nextCampaignSend(state) {
  let next = Infinity;
  for (const email of state.emails) {
    if (email.status !== "Scheduled" || email.delivery?.error || email.delivery?.inFlight) continue;
    const timestamp = Date.parse(email.scheduledAt);
    if (Number.isFinite(timestamp)) next = Math.min(next, timestamp);
  }
  return Number.isFinite(next) ? new Date(next).toISOString() : null;
}

export async function matchesProductionSend(email) {
  const { NETLIFY_DEV, NEON_BRANCH, PRODUCTION_SYNC_DATABASE_URL, DATABASE_URL } = process.env;
  if (NETLIFY_DEV !== "true" || NEON_BRANCH !== "development" || !useNeonCampaigns()
    || !PRODUCTION_SYNC_DATABASE_URL || !email.sentAt) return false;

  const endpoint = url => new URL(url).hostname.replace(/-pooler\./, ".");
  if (endpoint(DATABASE_URL) === endpoint(PRODUCTION_SYNC_DATABASE_URL)) return false;

  const source = neon(PRODUCTION_SYNC_DATABASE_URL);
  const [row] = await source`
    SELECT EXISTS (
      SELECT 1 FROM public.email_campaign_state, jsonb_array_elements(state->'emails') AS campaign
      WHERE singleton AND campaign->>'status' = 'Sent'
        AND campaign->>'id' = ${email.id} AND campaign->>'sentAt' = ${email.sentAt}
    ) AS matched`;
  return row.matched;
}

export async function readNeonCampaignState(sql = database()) {
  const [row] = await sql`SELECT state, revision FROM email_campaign_state WHERE singleton`;
  if (!row) throw new Error("Initialize the Neon campaign store before enabling it.");
  return row;
}

export async function writeNeonCampaignState(state, revision) {
  const sql = database();
  const rows = await sql`
    UPDATE email_campaign_state
    SET state = ${JSON.stringify(state)}::jsonb, revision = gen_random_uuid(),
        next_send_at = ${nextCampaignSend(state)}
    WHERE singleton AND revision = ${revision}
    RETURNING revision
  `;
  return rows.length === 1;
}

const readSchedule = (store) => store.getWithMetadata(scheduleKey, { type: "json" });

const writeSchedule = (store, entry, data) => {
  if (entry && !entry.etag && process.env.NETLIFY_DEV !== "true") {
    throw new Error("The campaign schedule did not return an ETag.");
  }
  const condition = entry?.etag ? { onlyIfMatch: entry.etag } : entry ? {} : { onlyIfNew: true };
  return store.setJSON(scheduleKey, data, condition);
};

export async function armCampaignSchedule(scheduledAt) {
  const store = campaignStore();
  for (let attempt = 0; attempt < 5; attempt++) {
    const entry = await readSchedule(store);
    const current = entry?.data?.nextSendAt;
    // Reserve the earlier time before committing the campaign to Neon.
    // The scheduler can deliver other work but cannot clear this reservation mid-save.
    const result = await writeSchedule(store, entry, {
      nextSendAt: current && current < scheduledAt ? current : scheduledAt,
      reservedUntil: Date.now() + schedulingWindowMs,
      checkedAt: entry?.data?.checkedAt ?? Date.now(),
      reservation: randomUUID(),
    });
    if (result.modified) return true;
  }
  return false;
}

async function readNextNeonSend() {
  const sql = database();
  const [row] = await sql`SELECT next_send_at FROM email_campaign_state WHERE singleton`;
  if (!row) throw new Error("Initialize the Neon campaign store before enabling it.");
  return row.next_send_at == null ? null : new Date(row.next_send_at).toISOString();
}

export async function runNeonCampaignSchedule(deliver) {
  const store = campaignStore();
  const entry = await readSchedule(store);
  const now = Date.now();
  if (entry && !(Date.parse(entry.data.nextSendAt) <= now)
    && now - entry.data.checkedAt < reconciliationIntervalMs) return;

  let nextSendAt = await readNextNeonSend();
  if (Date.parse(nextSendAt) <= now) {
    await deliver();
    nextSendAt = await readNextNeonSend();
  }

  if (entry?.data.reservedUntil > now) return;
  // A concurrent save changes the ETag, so an older read cannot erase its reservation.
  await writeSchedule(store, entry, { nextSendAt, checkedAt: now });
}

export async function seedCampaignSchedule(store, state) {
  await store.setJSON(scheduleKey, { nextSendAt: nextCampaignSend(state), checkedAt: Date.now() });
}
