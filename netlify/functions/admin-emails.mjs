import { requireAdmin } from "./_shared/admin-auth.js";
import { campaignsPaused } from "./_shared/campaign-storage.mjs";
import {
  audienceTags, CampaignError, countRecipients, deleteCampaign, deliverDueBatch, publicCampaign,
  readAudience, readCampaigns, readCampaignStats, readLatestCampaignStats, saveCampaign, saveEmailSettings, sendTestEmail,
} from "./_shared/email-campaigns.mjs";

const json = (body, status = 200) => Response.json(body, {
  status,
  headers: { "Cache-Control": "no-store" },
});

export default async (request) => {
  const { hostname, searchParams: params } = new URL(request.url);
  const view = params.get("view");
  const statsView = view === "stats" || view === "latest-stats";
  if (statsView && request.method !== "GET") {
    return new Response(null, { status: 405, headers: { Allow: "GET" } });
  }
  const authError = await requireAdmin(request, { checkOrigin: request.method !== "GET" });
  if (authError) return authError;

  try {
    if (request.method === "GET") {
      if (statsView) {
        const localAdmin = ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
        if (view === "latest-stats") return json(await readLatestCampaignStats({ localAdmin }));
        return json({ stats: await readCampaignStats(params.get("id"), { localAdmin }) });
      }
      if (view === "settings") {
        const { settings } = await readCampaigns();
        return json({ settings });
      }
      const [state, people] = await Promise.all([readCampaigns(), readAudience()]);
      return json({
        settings: state.settings,
        emails: state.emails.map(publicCampaign),
        tags: audienceTags(people),
      });
    }
    if (request.method !== "POST") {
      return new Response(null, { status: 405, headers: { Allow: "GET, POST" } });
    }
    if (campaignsPaused()) return json({ error: "Email changes are paused for maintenance." }, 503);

    const input = await request.json().catch(() => null);
    if (input?.action === "settings") return json({ settings: await saveEmailSettings(input.settings) });
    if (input?.action === "count") return json({ count: await countRecipients(input.email) });
    if (input?.action === "test") {
      await sendTestEmail(input);
      return json({ ok: true });
    }
    if (input?.action === "delete") {
      await deleteCampaign(input.id, input.revision);
      return json({ ok: true });
    }
    if (!input) return json({ error: "Invalid request." }, 400);
    const people = input.action === "draft" ? [] : await readAudience();
    let email = await saveCampaign(input, people);
    if (input.action === "send") {
      try {
        email = await deliverDueBatch(people, email.id) ?? email;
      } catch (error) {
        console.error("Unable to process the queued email", email.id, error);
        return json({ email: publicCampaign(email), message: "Email queued. Check the list for its delivery status." });
      }
    }
    return json({ email: publicCampaign(email) });
  } catch (error) {
    if (error instanceof CampaignError) return json({ error: error.message }, error.status);
    console.error("Admin email request failed", error);
    return json({ error: "Unable to process this email request." }, 500);
  }
};
