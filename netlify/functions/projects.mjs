import { neon } from "@neondatabase/serverless";
import { requireAdmin } from "./_shared/admin-auth.js";

const json = (data, status = 200) => Response.json(data, {
  status,
  headers: { "Cache-Control": "no-store" },
});

function database() {
  const { DATABASE_URL, NETLIFY_DEV, NEON_BRANCH } = process.env;
  if (!DATABASE_URL || (NETLIFY_DEV === "true" && NEON_BRANCH !== "development")) {
    throw new Error("Configure the Neon database for this environment.");
  }
  return neon(DATABASE_URL);
}

export default async request => {
  const listing = request.method === "GET";
  const editing = request.method === "PUT";
  if (!listing && !editing && request.method !== "POST") return new Response(null, {
    status: 405,
    headers: { Allow: "GET, POST, PUT" },
  });
  const authError = await requireAdmin(request, { checkOrigin: !listing });
  if (authError) return authError;

  try {
    const sql = database();
    const timeSpent = sql`(
      SELECT coalesce(sum(extract(epoch FROM stopped_at - started_at) * 1000), 0)::float8
      FROM time_entries
      WHERE project_id = projects.id AND stopped_at IS NOT NULL
    ) AS "timeSpentMs"`;
    const projectFields = sql`id, name, color, projects.contact_id AS "contactId", projects.organization_id AS "organizationId",
      (SELECT o.name FROM organizations o WHERE o.id = projects.organization_id) AS organization,
      (SELECT o.website FROM organizations o WHERE o.id = projects.organization_id) AS website,
      budgeted_hours::float8 AS "budgetedHours", created_at AS "createdAt", ${timeSpent}`;
    if (listing) {
      const projects = await sql`
        SELECT ${projectFields}
        FROM projects ORDER BY created_at DESC, id
      `;
      return json({ projects });
    }

    const input = await request.json();
    const name = typeof input.name === "string" ? input.name.trim() : "";
    const contactId = input.contactId ?? null;
    const organizationId = input.organizationId ?? null;
    const color = input.color ?? null;
    if (color !== null && (typeof color !== "string" || !/^#[0-9a-f]{6}$/i.test(color))) {
      return json({ error: "Choose a valid project color." }, 400);
    }
    if (!name) return json({ error: "Enter a project title." }, 400);
    if (name.length > 120) return json({ error: "Project titles must be 120 characters or fewer." }, 400);
    const validId = value => typeof value === "string" && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value);
    if (editing && !validId(input.id)) return json({ error: "Invalid project ID." }, 400);
    if (!contactId && !organizationId) return json({ error: "Choose an organization or contact." }, 400);
    if (organizationId !== null && !validId(organizationId)) return json({ error: "Invalid organization." }, 400);
    if (contactId !== null && !validId(contactId)) {
      return json({ error: "Choose a contact." }, 400);
    }
    const budgetedHours = input.budgetedHours ?? null;
    if (budgetedHours !== null && (!Number.isFinite(budgetedHours) || budgetedHours < 0)) {
      return json({ error: "Enter zero or more hours for Time Budgeted." }, 400);
    }
    // Keep the original organization on edits even if its primary contact has moved.
    const client = sql`
      SELECT c.id AS contact_id, coalesce(o.id, c.organization_id) AS organization_id
      FROM (SELECT ${contactId}::uuid AS person, ${organizationId}::uuid AS company) choice
      LEFT JOIN audience_contacts c ON c.id = choice.person
      LEFT JOIN organizations o ON o.id = choice.company
      WHERE (choice.person IS NULL OR c.id IS NOT NULL)
        AND (choice.company IS NULL OR o.id IS NOT NULL)
        AND (c.id IS NULL OR o.id IS NULL OR c.organization_id = o.id
             OR EXISTS (SELECT 1 FROM projects old WHERE old.id = ${editing ? input.id : null}
                        AND old.contact_id = c.id AND old.organization_id = o.id))`;
    if (editing) {
      const [project] = await sql`
        UPDATE projects
        SET name = ${name}, color = coalesce(${color}, color), contact_id = client.contact_id, organization_id = client.organization_id, budgeted_hours = ${budgetedHours}, updated_at = now()
        FROM (${client}) client WHERE projects.id = ${input.id}
        RETURNING ${projectFields}
      `;
      if (!project) return json({ error: "Project or selected client is no longer available." }, 404);
      return json({ project });
    }
    const [project] = await sql`
      INSERT INTO projects (name, color, contact_id, organization_id, budgeted_hours)
      SELECT ${name}, ${color ?? "#0f766e"}, contact_id, organization_id, ${budgetedHours} FROM (${client}) client
      RETURNING ${projectFields}
    `;
    if (!project) return json({ error: "Choose a valid organization and matching contact." }, 404);
    return json({ project }, 201);
  } catch (error) {
    if (error.code === "23503") return json({ error: "Choose a valid organization and matching contact." }, 404);
    console.error("Projects request failed.", request.method, error.code || error.name);
    if (listing) return json({ error: "Unable to load projects. Please try again." }, 500);
    return json({ error: "Unable to save the project. Please try again." }, 500);
  }
};
