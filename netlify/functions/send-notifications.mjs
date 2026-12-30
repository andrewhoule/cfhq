import { database } from "./_shared/maintenance-agreements-store.mjs";
import { checkTimers, deliverAlerts, notificationOwner } from "./_shared/notifications.mjs";

export default async () => {
  if (process.env.NETLIFY_DEV === "true" || process.env.NEON_BRANCH === "development"
    || (process.env.CONTEXT && process.env.CONTEXT !== "production")) return;
  const sql = database();
  await checkTimers(sql, notificationOwner());
  await deliverAlerts(sql);
  // Keep the unique key while a dismissed timer is still running.
  await sql`DELETE FROM admin_notifications
    WHERE coalesce(resolved_at, dismissed_at) < now() - interval '90 days'
      AND (timer_id IS NULL OR resolved_at IS NOT NULL)`;
};
