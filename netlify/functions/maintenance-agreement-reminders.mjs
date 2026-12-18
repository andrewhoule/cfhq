import { deliverEmailMessage } from "./_shared/email-delivery.mjs";
import { readAudience } from "./_shared/contact-data.mjs";

export const config = {
  schedule: "0 13 * * *",
};

const reminderDays = 30;
const timeZone = "America/New_York";
const emailFrom = "andrew@craftandfunction.com";
const emailFromName = "Craft and Function";
const alertEmail = "andrew@craftandfunction.com";

const escapeHtml = (value) => String(value || "").replace(/[&<>'"]/g, (character) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  "'": "&#39;",
  "\"": "&quot;",
})[character]);

const getDateInTimeZone = (date = new Date()) => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date).filter((part) => part.type !== "literal").map((part) => [part.type, part.value]));

  return `${parts.year}-${parts.month}-${parts.day}`;
};

const addDays = (date, days) => {
  const [year, month, day] = date.split("-").map(Number);
  const result = new Date(Date.UTC(year, month - 1, day + days));
  return result.toISOString().slice(0, 10);
};

const formatDate = (date) => new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "long",
  day: "numeric",
  year: "numeric",
}).format(new Date(`${date}T00:00:00Z`));

const buildEmailHtml = (agreements, reminderDate) => {
  const rows = agreements.map((person) => {
    const name = [person.firstName, person.lastName].filter(Boolean).join(" ") || "Unnamed contact";
    const organization = String(person.organization || "").trim();
    const email = String(person.email || "").trim();

    return `<tr>
      <td style="padding:10px;border-bottom:1px solid #ddd">${escapeHtml(name)}</td>
      <td style="padding:10px;border-bottom:1px solid #ddd">${escapeHtml(organization || "—")}</td>
      <td style="padding:10px;border-bottom:1px solid #ddd">${escapeHtml(email || "—")}</td>
      <td style="padding:10px;border-bottom:1px solid #ddd">${escapeHtml(formatDate(person.maintenanceAgreementEndsOn))}</td>
    </tr>`;
  }).join("");

  return `<!doctype html>
<html lang="en">
  <body style="font-family:Arial,sans-serif;color:#222">
    <h1 style="font-size:22px">Maintenance agreement reminder</h1>
    <p>${agreements.length === 1 ? "One agreement is" : `${agreements.length} agreements are`} scheduled to end in ${reminderDays} days, on ${escapeHtml(formatDate(reminderDate))}.</p>
    <table style="border-collapse:collapse;width:100%;max-width:800px">
      <thead>
        <tr>
          <th style="padding:10px;text-align:left;border-bottom:2px solid #222">Contact</th>
          <th style="padding:10px;text-align:left;border-bottom:2px solid #222">Organization</th>
          <th style="padding:10px;text-align:left;border-bottom:2px solid #222">Email</th>
          <th style="padding:10px;text-align:left;border-bottom:2px solid #222">Ends</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  </body>
</html>`;
};

const sendReminder = (toEmail, agreements, reminderDate) => deliverEmailMessage({
  From: { Email: emailFrom, Name: emailFromName },
  ReplyTo: { Email: emailFrom },
  To: [{ Email: toEmail }],
  Subject: `Maintenance agreement${agreements.length === 1 ? "" : "s"} ending in ${reminderDays} days`,
  HTMLPart: buildEmailHtml(agreements, reminderDate),
});

export default async () => {
  const today = getDateInTimeZone();
  const reminderDate = addDays(today, reminderDays);
  const audience = await readAudience();
  const agreements = audience.filter((person) =>
    String(person.maintenanceAgreementEndsOn || "").trim() === reminderDate
  );

  if (!agreements.length) {
    return Response.json({ sent: 0, reminderDate });
  }

  await sendReminder(alertEmail, agreements, reminderDate);
  return Response.json({ sent: 1, agreements: agreements.length, reminderDate });
};
