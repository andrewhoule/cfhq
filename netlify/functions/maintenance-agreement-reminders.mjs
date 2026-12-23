import { agreementReminder } from "../../src/admin/emails/agreement-reminder.mjs";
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

const sendReminder = (toEmail, agreements, reminderDate) => deliverEmailMessage({
  From: { Email: emailFrom, Name: emailFromName },
  ReplyTo: { Email: emailFrom },
  To: [{ Email: toEmail }],
  Subject: `Maintenance agreement${agreements.length === 1 ? "" : "s"} ending in ${reminderDays} days`,
  ...agreementReminder(agreements, reminderDate, reminderDays),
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
