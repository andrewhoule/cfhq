import { readAudience } from "./_shared/contact-data.mjs";
import { requireAdmin, toLegacyEvent, toResponse } from "./_shared/admin-auth.js";


const handler = async (event) => {
  if (event.httpMethod !== "GET") {
    return {
      statusCode: 405,
      headers: { Allow: "GET" },
      body: "Method Not Allowed",
    };
  }

  try {
    const audience = await readAudience();
    const tags = new Set();

    audience.forEach((person) => {
      if (!Array.isArray(person.tags)) return;
      person.tags.forEach((tag) => {
        const normalized = String(tag || "").trim();
        if (normalized) tags.add(normalized);
      });
    });

    return {
      statusCode: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      },
      body: JSON.stringify({ tags: Array.from(tags).sort() }),
    };
  } catch (error) {
    return {
      statusCode: 500,
      body: "Failed to load audience tags",
    };
  }
};

export default async (request) => {
  const authError = await requireAdmin(request);
  if (authError) return authError;

  return toResponse(await handler(await toLegacyEvent(request)));
};
