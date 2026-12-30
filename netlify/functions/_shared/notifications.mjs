import { database } from "./maintenance-agreements-store.mjs";
import { sendClientReceipt, agreementOrigin, sendAdminConfirmation, sendProviderUpdate, sendActivityAlert } from "./maintenance-agreement-mail.mjs";

// Agreement alerts belong to the HQ owner. Timers are private to the person running them.
export const notificationOwner = () => process.env.NOTIFICATION_OWNER_ID
  || process.env.NEON_ADMIN_USER_IDS?.split(",")[0].trim();

export async function checkTimers(sql, userId) {
  if (!userId) return;
  // Lock the running entry so a concurrent stop always resolves the reminder.
  await sql`
    INSERT INTO admin_notifications (kind, timer_id, owner_id, subject)
    SELECT 'timer', t.id, t.user_id, coalesce(p.name, nullif(t.description, ''), 'Unassigned timer')
    FROM time_entries t LEFT JOIN projects p ON p.id = t.project_id
    WHERE t.user_id = ${userId} AND t.stopped_at IS NULL AND NOT t.suppress_reminder
      AND t.started_at <= now() - interval '4 hours'
      AND NOT EXISTS (SELECT FROM admin_notifications n WHERE n.timer_id = t.id)
    FOR UPDATE OF t
    ON CONFLICT (timer_id) DO NOTHING`;
}

async function sendAlert(item, origin) {
  const agreement = { id: item.agreement_id, title: item.subject, clientName: item.client_name };
  if (item.kind === "signed") return sendProviderUpdate(agreement, origin);
  if (item.kind === "completed") return sendAdminConfirmation(agreement, origin);
  const timer = item.kind === "timer";
  const url = new URL(timer ? "/time/" : "/maintenance-agreements/detail/", origin);
  if (!timer) url.searchParams.set("id", item.agreement_id);
  return sendActivityAlert(timer ? "Timer running for over four hours" : "Agreement viewed",
    timer ? `${item.subject} has been running for at least four hours.`
      : `The client link for ${item.subject} (${item.client_name}) was opened for the first time.`,
    timer ? "View Timer" : "View Agreement", url.href);
}

// Claim a small batch atomically. A crashed invocation releases its lease after five minutes.
export async function deliverAlerts(sql, requestUrl, agreementId = null) {
  const owner = notificationOwner();
  if (!owner || (process.env.NEON_BRANCH === "development" && process.env.NETLIFY_DEV !== "true")) return;
  const origin = agreementOrigin(requestUrl);
  const items = await sql`
    WITH due AS (
      SELECT id FROM admin_notifications
      WHERE next_attempt_at <= now() AND resolved_at IS NULL
        AND (owner_id IS NULL OR owner_id = ${owner})
        AND (${agreementId}::uuid IS NULL OR agreement_id = ${agreementId})
      ORDER BY created_at LIMIT 5 FOR UPDATE SKIP LOCKED
    )
    UPDATE admin_notifications n SET attempts = attempts + 1, next_attempt_at = now() + interval '5 minutes'
    FROM due WHERE n.id = due.id RETURNING n.*`;
  await Promise.all(items.map(async item => {
    try {
      await sendAlert(item, origin);
    } catch {
      console.error("Notification delivery failed", item.kind, item.id, item.attempts);
      await sql`UPDATE admin_notifications SET next_attempt_at =
        CASE WHEN attempts < 6 THEN now() + interval '1 minute' * power(2, attempts) END
        WHERE id = ${item.id} AND resolved_at IS NULL`;
      return;
    }
    await sql`UPDATE admin_notifications SET email_sent_at = now(), next_attempt_at = NULL WHERE id = ${item.id}`;
  }));
}

// Mail failures must never turn a successful signature into a failed signing response.
export async function notifyAgreementSignature(agreement, requestUrl) {
  const jobs = [deliverAlerts(database(), requestUrl, agreement.id)];
  if (agreement.deliveryStatus === "signed") jobs.push(sendClientReceipt(agreement, requestUrl));
  const results = await Promise.allSettled(jobs);
  results.forEach((result, index) => {
    if (result.status === "rejected") console.error(index ? "Client receipt failed" : "Admin notification deferred", agreement.id);
  });
}
