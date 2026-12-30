import { neon } from "@neondatabase/serverless";
import { requireAdminIdentity } from "./_shared/admin-auth.js";

const json = (body, status = 200) => Response.json(body, {
  status, headers: { "Cache-Control": "no-store" },
});

export default async request => {
  const writing = request.method === "POST";
  if (!writing && request.method !== "GET") {
    return new Response(null, { status: 405, headers: { Allow: "GET, POST" } });
  }
  const user = await requireAdminIdentity(request, { checkOrigin: writing });
  if (user instanceof Response) return user;
  const { DATABASE_URL, NETLIFY_DEV, NEON_BRANCH } = process.env;
  if (!DATABASE_URL || (NETLIFY_DEV === "true" && NEON_BRANCH !== "development")) {
    return json({ error: "Configure the time tracking database." }, 503);
  }

  try {
    const sql = neon(DATABASE_URL);
    const params = new URL(request.url).searchParams;
    if (!writing && params.get("view") === "report") {
      const from = Date.parse(params.get("from"));
      const until = Date.parse(params.get("until"));
      if (!(from < until)) return json({ error: "Choose a valid date range." }, 400);
      const rows = await sql`
        WITH period AS (
          SELECT ${new Date(from).toISOString()}::timestamptz AS lo,
                 ${new Date(until).toISOString()}::timestamptz AS hi
        ), clipped AS (
          SELECT project_id, description, greatest(started_at, lo) AS start_time,
                 least(stopped_at, hi) AS end_time
          FROM time_entries CROSS JOIN period
          WHERE started_at < hi AND stopped_at > lo
        ), totals AS (
          SELECT project_id, count(*) AS entries,
            sum(extract(epoch FROM end_time - start_time) * 1000) AS ms,
            json_agg(json_build_object(
              'description', description, 'startedAt', start_time, 'stoppedAt', end_time
            ) ORDER BY start_time DESC, end_time DESC) AS details
          FROM clipped
          GROUP BY project_id
        )
        SELECT p.id, p.name, CASE WHEN p.id IS NOT NULL THEN coalesce(o.color, '#a3a3a3') END AS color, p.organization_id AS "organizationId", o.name AS organization, coalesce(t.entries, 0)::int AS entries,
               coalesce(t.ms, 0)::bigint AS milliseconds, coalesce(t.details, '[]'::json) AS details
        FROM projects p FULL JOIN totals t ON p.id = t.project_id
        LEFT JOIN organizations o ON o.id = p.organization_id
        ORDER BY lower(p.name), p.id`;
      return json({ projects: rows.map(row => ({ ...row, milliseconds: Number(row.milliseconds) })) });
    }
    const operations = [];
    if (writing) {
      const input = await request.json().catch(() => null);
      const validId = value => typeof value === "string" && /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value);
      if (input?.projectId != null && !validId(input.projectId)) return json({ error: "Choose a project." }, 400);
      if (input?.action === "start") {
        const description = input.description ?? "";
        if (typeof description !== "string" || description.length > 500) {
          return json({ error: "Enter a description of up to 500 characters." }, 400);
        }
        operations.push(sql`
          INSERT INTO time_entries (user_id, project_id, description)
          VALUES (${user.id}, ${input.projectId ?? null}, ${description.trim()})
          ON CONFLICT (user_id) WHERE stopped_at IS NULL DO NOTHING RETURNING id`);
      } else if (input?.action === "resume" && validId(input.id)) {
        operations.push(sql`
          INSERT INTO time_entries (user_id, project_id, description)
          SELECT ${user.id}, project_id, description FROM time_entries
          WHERE id = ${input.id} AND stopped_at IS NOT NULL
          ON CONFLICT (user_id) WHERE stopped_at IS NULL DO NOTHING RETURNING id`);
      } else if (input?.action === "edit" && validId(input.id)) {
        const { startedAt, stoppedAt } = input;
        const validTime = value => typeof value === "string" && Number.isFinite(Date.parse(value))
          && new Date(value).toISOString() === value;
        if (!validTime(startedAt) || !validTime(stoppedAt) || Date.parse(stoppedAt) <= Date.parse(startedAt)) {
          return json({ error: "Enter an end time after the start time." }, 400);
        }
        operations.push(sql`
          UPDATE time_entries SET started_at = ${startedAt}, stopped_at = ${stoppedAt},
            project_id = CASE WHEN ${Object.hasOwn(input, "projectId")} THEN ${input.projectId ?? null}::uuid ELSE project_id END
          WHERE id = ${input.id} AND stopped_at IS NOT NULL RETURNING id`);
      } else if (input?.action === "delete" && validId(input.id)) {
        operations.push(sql`
          DELETE FROM time_entries WHERE id = ${input.id} AND stopped_at IS NOT NULL RETURNING id`);
      } else if (input?.action === "stop" && validId(input.id)) {
        operations.push(sql`
          UPDATE time_entries SET stopped_at = greatest(started_at, now())
          WHERE user_id = ${user.id} AND id = ${input.id} AND stopped_at IS NULL RETURNING id`);
      } else return json({ error: "Invalid timer action." }, 400);
    }
    const results = await sql.transaction([
      ...operations,
      sql`SELECT t.id, t.project_id AS "projectId", t.description, t.started_at AS "startedAt",
                 p.name AS "projectName", CASE WHEN p.id IS NOT NULL THEN coalesce(o.color, '#a3a3a3') END AS "projectColor", o.name AS organization, coalesce(nullif(o.website, ''), c.website) AS website
          FROM time_entries t LEFT JOIN projects p ON p.id = t.project_id
          LEFT JOIN organizations o ON o.id = p.organization_id
          LEFT JOIN audience_contacts c ON c.id = p.contact_id AND c.organization_id IS NOT DISTINCT FROM p.organization_id
          WHERE t.user_id = ${user.id} AND t.stopped_at IS NULL`,
      sql`SELECT t.id, t.project_id AS "projectId", t.description, t.started_at AS "startedAt", t.stopped_at AS "stoppedAt",
                 p.name AS "projectName", CASE WHEN p.id IS NOT NULL THEN coalesce(o.color, '#a3a3a3') END AS "projectColor", o.name AS organization, coalesce(nullif(o.website, ''), c.website) AS website
          FROM time_entries t LEFT JOIN projects p ON p.id = t.project_id
          LEFT JOIN organizations o ON o.id = p.organization_id
          LEFT JOIN audience_contacts c ON c.id = p.contact_id AND c.organization_id IS NOT DISTINCT FROM p.organization_id
          WHERE t.stopped_at IS NOT NULL ORDER BY t.started_at DESC LIMIT 25`,
      sql`SELECT clock_timestamp() AS "serverTime"`,
    ]);
    const [[active], entries, [clock]] = results.slice(-3);
    const state = { active: active ?? null, entries, serverTime: clock.serverTime };
    if (writing && !results[0].length) {
      return json({ ...state, error: "The timer or entry has changed. The list has been refreshed." }, 409);
    }
    return json(state);
  } catch (error) {
    if (error.code === "23503") return json({ error: "This project is unavailable. Refresh to choose another." }, 409);
    console.error("Time tracking failed.", error.code || error.name);
    return json({ error: "Unable to access time entries. Please try again." }, 500);
  }
};
