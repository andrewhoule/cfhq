import { requireAdminIdentity } from "./_shared/admin-auth.js";
import { agreementIdPattern, database } from "./_shared/maintenance-agreements-store.mjs";
import { checkTimers, deliverAlerts, notificationOwner } from "./_shared/notifications.mjs";

const json = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

export default async request => {
  const writing = request.method === "POST";
  if (!writing && request.method !== "GET") return new Response(null, { status: 405, headers: { Allow: "GET, POST" } });
  const user = await requireAdminIdentity(request, { checkOrigin: writing });
  if (user instanceof Response) return user;
  try {
    const sql = database();
    const primary = user.id === notificationOwner();
    const visible = sql`(owner_id = ${user.id} OR (owner_id IS NULL AND ${primary}))
      AND dismissed_at IS NULL AND resolved_at IS NULL`;
    if (writing) {
      const { action, id } = await request.json().catch(() => null) ?? {};
      if (action === "read-all") {
        await sql`UPDATE admin_notifications SET read_at = now() WHERE ${visible} AND read_at IS NULL`;
      } else if (["read", "dismiss"].includes(action) && typeof id === "string" && agreementIdPattern.test(id)) {
        await sql`UPDATE admin_notifications SET read_at = coalesce(read_at, now()),
          dismissed_at = CASE WHEN ${action === "dismiss"} THEN now() END
          WHERE ${visible} AND id = ${id}`;
      } else return json({ error: "Invalid notification action." }, 400);
      return json({ ok: true });
    }

    // Netlify Dev has no minute scheduler. Only local MailHog receives these messages.
    if (process.env.NETLIFY_DEV === "true" && primary) {
      await checkTimers(sql, user.id);
      await deliverAlerts(sql, request.url).catch(() => console.error("Local alert delivery deferred"));
    }
    const params = new URL(request.url).searchParams;
    const [counts] = await sql`
      SELECT count(*)::int AS unread,
        EXISTS (SELECT FROM time_entries WHERE user_id = ${user.id} AND stopped_at IS NULL) AS "timerRunning"
      FROM admin_notifications WHERE ${visible} AND read_at IS NULL`;
    if (!params.has("list")) return json(counts);
    const offset = Number(params.get("offset"));
    if (!Number.isSafeInteger(offset) || offset < 0) return json({ error: "Invalid page." }, 400);
    const limit = 30;
    const items = await sql`
      SELECT id, kind, subject, client_name AS "clientName", agreement_id AS "agreementId",
        created_at AS "createdAt", read_at IS NULL AS unread
      FROM admin_notifications WHERE ${visible} AND (${params.get("list") !== "unread"} OR read_at IS NULL)
      ORDER BY created_at DESC, id DESC LIMIT ${limit + 1} OFFSET ${offset}`;
    return json({ ...counts, items: items.slice(0, limit), more: items.length > limit });
  } catch (error) {
    console.error("Notification request failed", error.code || error.name);
    return json({ error: "Unable to update notifications." }, 500);
  }
};
