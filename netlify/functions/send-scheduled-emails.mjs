import { deliverDueBatch, readAudience, readCampaigns } from "./_shared/email-campaigns.mjs";
import { campaignsPaused, nextCampaignSend, runNeonCampaignSchedule, useNeonCampaigns } from "./_shared/campaign-storage.mjs";

const deliver = async () => deliverDueBatch(await readAudience());

export default async () => {
  if (process.env.NETLIFY_DEV === "true" || campaignsPaused()) return new Response(null, { status: 204 });
  if (useNeonCampaigns()) {
    await runNeonCampaignSchedule(deliver);
  } else if (Date.parse(nextCampaignSend(await readCampaigns())) <= Date.now()) {
    await deliver();
  }
  return new Response(null, { status: 204 });
};
