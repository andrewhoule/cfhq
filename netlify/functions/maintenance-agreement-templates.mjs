import { neon } from "@neondatabase/serverless";
import { requireAdmin } from "./_shared/admin-auth.js";

const json = (body, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const database = () => {
  const { DATABASE_URL, NETLIFY_DEV, NEON_BRANCH } = process.env;
  if (!DATABASE_URL || (NETLIFY_DEV === "true" && NEON_BRANCH !== "development")) {
    throw new Error("Configure the Neon database for this environment.");
  }
  return neon(DATABASE_URL);
};

export default async (request) => {
  if (!["GET", "POST", "PUT", "DELETE"].includes(request.method)) return new Response(null, { status: 405, headers: { Allow: "GET, POST, PUT, DELETE" } });
  const authError = await requireAdmin(request, { checkOrigin: request.method !== "GET" });
  if (authError) return authError;

  try {
    const sql = database();
    if (request.method === "GET") {
      const templates = await sql`SELECT id, name, terms_content AS "termsContent", updated_at AS "updatedAt" FROM maintenance_agreement_templates ORDER BY CASE id WHEN 'hourly-maintenance' THEN 1 WHEN 'retainer-maintenance' THEN 2 ELSE 3 END, name`;
      return json({ templates });
    }
    if (request.method === "DELETE") {
      const { id } = await request.json();
      if (typeof id !== "string") return json({ error: "Choose a valid template." }, 400);
      const [deleted] = await sql`DELETE FROM maintenance_agreement_templates WHERE id = ${id} RETURNING id`;
      return deleted ? json({ deleted: true }) : json({ error: "Template not found." }, 404);
    }
    const { id, name, termsContent } = await request.json();
    if (typeof name !== "string" || !name.trim() || name.trim().length > 120
      || !termsContent || termsContent.type !== "doc" || !Array.isArray(termsContent.content)) {
      return json({ error: "Enter a template name and valid agreement content." }, 400);
    }
    let template;
    if (request.method === "POST") {
      const newId = crypto.randomUUID();
      [template] = await sql`INSERT INTO maintenance_agreement_templates (id, name, terms_content) VALUES (${newId}, ${name.trim()}, ${JSON.stringify(termsContent)}::jsonb) RETURNING id, name, terms_content AS "termsContent"`;
    } else if (typeof id === "string") {
      [template] = await sql`UPDATE maintenance_agreement_templates SET name = ${name.trim()}, terms_content = ${JSON.stringify(termsContent)}::jsonb, updated_at = now() WHERE id = ${id} RETURNING id, name, terms_content AS "termsContent"`;
    }
    return template ? json({ template }) : json({ error: "Template not found. Run the agreement templates migration." }, 404);
  } catch (error) {
    console.error("Unable to load or save agreement templates.", error.code || error.name);
    return json({ error: "Unable to load or save agreement templates." }, 500);
  }
};
