import { brandedEmail, escapeHtml } from "./email-layout.mjs";

const formatDate = (date) => new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "long",
  day: "numeric",
  year: "numeric",
}).format(new Date(`${date}T00:00:00Z`));

export const agreementReminder = (agreements, reminderDate, reminderDays) => {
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

  return brandedEmail(`<h1 style="margin:0 0 16px;font-size:22px">Maintenance agreement reminder</h1>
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
`, 800);
};
