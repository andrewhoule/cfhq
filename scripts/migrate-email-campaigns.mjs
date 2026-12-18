import { isDeepStrictEqual } from "node:util";
import { readFile } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";
import {
  campaignBlob, campaignStore, emptyCampaignState, nextCampaignSend,
  readNeonCampaignState, seedCampaignSchedule,
} from "../netlify/functions/_shared/campaign-storage.mjs";

async function main() {
  const mode = process.argv[2];
  const { DATABASE_URL_UNPOOLED, NEON_BRANCH, NETLIFY_SITE_ID, NETLIFY_AUTH_TOKEN } = process.env;
  if (!["--empty-development", "--import-blobs"].includes(mode) || process.argv.length !== 3) {
    throw new Error("Choose --empty-development or --import-blobs.");
  }
  if (!DATABASE_URL_UNPOOLED || new URL(DATABASE_URL_UNPOOLED).hostname.split(".")[0].endsWith("-pooler")) {
    throw new Error("Set DATABASE_URL_UNPOOLED to the direct URL for the target Neon branch.");
  }
  if (mode === "--empty-development" && NEON_BRANCH !== "development") {
    throw new Error("--empty-development requires NEON_BRANCH=development.");
  }
  if (mode === "--import-blobs" && (!NETLIFY_SITE_ID || !NETLIFY_AUTH_TOKEN)) {
    throw new Error("Set NETLIFY_SITE_ID and NETLIFY_AUTH_TOKEN for the source Netlify site.");
  }

  const store = mode === "--import-blobs"
    ? campaignStore({ siteID: NETLIFY_SITE_ID, token: NETLIFY_AUTH_TOKEN })
    : null;
  const readSource = async () => (await store.get(campaignBlob, { type: "json" })) ?? emptyCampaignState();
  const state = store ? await readSource() : emptyCampaignState();
  if (!state?.settings || !Array.isArray(state.emails)) throw new Error("Invalid campaign data.");
  if (state.emails.some((email) => email.delivery?.inFlight
    && Date.now() - Date.parse(email.delivery.attemptedAt) < 120000)) {
    throw new Error("A campaign is still sending. Wait for it to finish and retry.");
  }

  const sql = neon(DATABASE_URL_UNPOOLED);
  const migration = await readFile(new URL("../db/migrations/002_create_email_campaign_state.sql", import.meta.url), "utf8");
  await sql.query(migration);
  await sql`
    INSERT INTO email_campaign_state (state, next_send_at)
    VALUES (${JSON.stringify(state)}::jsonb, ${nextCampaignSend(state)})
    ON CONFLICT (singleton) DO NOTHING
  `;
  const saved = await readNeonCampaignState(sql);
  if (!isDeepStrictEqual(saved.state, state)) {
    throw new Error("Neon already contains different campaign data. The import did not overwrite it.");
  }
  if (store) {
    if (!isDeepStrictEqual(state, await readSource())) {
      throw new Error("Campaign data changed during the import. Keep email changes paused and inspect the target before proceeding.");
    }
    await seedCampaignSchedule(store, saved.state);
  }
  console.log(`Verified ${saved.state.emails.length} campaigns and sender settings in Neon.`);
}

main().catch((error) => {
  // Database and network errors may contain connection or campaign details.
  const knownErrors = [
    "Choose ", "Set ", "--empty-development ", "Invalid campaign data.",
    "A campaign is still sending.", "Neon already contains different campaign data.",
    "Campaign data changed during the import.",
  ];
  const message = knownErrors.some((prefix) => error.message.startsWith(prefix))
    ? error.message
    : `Campaign migration failed (${error.code || error.name}).`;
  console.error(message);
  process.exitCode = 1;
});
