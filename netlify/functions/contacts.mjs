import { requireAdmin, toLegacyEvent, toResponse } from "./_shared/admin-auth.js";
import {
  editableFields,
  mutateNeonAudience,
  readAudience,
} from "./_shared/contact-data.mjs";

const normalizeRecord = (record) => {
  const normalized = Object.fromEntries(
    editableFields.map((field) => [field, String(record?.[field] || "").trim()]),
  );
  for (const field of ["maintenanceAgreementSentOn", "maintenanceAgreementEndsOn"]) {
    const maintenanceDate = normalized[field];
    if (!maintenanceDate) {
      normalized[field] = null;
      continue;
    }

    const parsedDate = new Date(`${maintenanceDate}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(maintenanceDate)
      || Number.isNaN(parsedDate.getTime())
      || parsedDate.toISOString().slice(0, 10) !== maintenanceDate) {
      throw new TypeError("Maintenance agreement dates must be valid dates.");
    }
  }
  normalized.tags = Array.isArray(record?.tags)
    ? record.tags.map((tag) => String(tag || "").trim()).filter(Boolean)
    : [];
  return normalized;
};

const handler = async (event) => {
  if (!["GET", "POST", "PUT", "PATCH", "DELETE"].includes(event.httpMethod)) {
    return {
      statusCode: 405,
      headers: {
        Allow: "GET, POST, PUT, PATCH, DELETE",
      },
      body: "Method Not Allowed",
    };
  }

  try {
    if (event.httpMethod !== "GET") {
      const { id, record } = JSON.parse(event.body || "{}");
      const action = { POST: "create", PUT: "update", PATCH: "notes", DELETE: "delete" }[event.httpMethod];
      if (action === "notes" && typeof record?.notes !== "string") {
        throw new TypeError("Notes must be text.");
      }
      const changedRecord = await mutateNeonAudience(
        action,
        id,
        action === "notes" ? { notes: record.notes.trim() } : action === "delete" ? null : normalizeRecord(record),
        record?.unsubscribed == null ? null : record.unsubscribed === true,
      );

      return {
        statusCode: 200,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
        body: JSON.stringify({ record: changedRecord }),
      };
    }

    const audience = await readAudience();

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
      body: JSON.stringify(audience),
    };
  } catch (error) {
    return {
      statusCode: error instanceof RangeError ? 404 : error instanceof TypeError ? 400 : 500,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ error: error.message || "Audience request failed." }),
    };
  }
};

export default async (request) => {
  const authError = await requireAdmin(request, { checkOrigin: request.method !== "GET" });
  if (authError) return authError;

  return toResponse(await handler(await toLegacyEvent(request)));
};
