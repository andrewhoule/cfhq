import { PDFDocument } from 'pdf-lib';
import { requireAdmin } from './_shared/admin-auth.js';
import { agreementIdPattern, database } from './_shared/maintenance-agreements-store.mjs';
import { normalizeAgreementTitle } from './_shared/maintenance-agreement-content.mjs';

const headers = { 'Cache-Control': 'private, no-store' };
const fail = (error, status = 400) => Response.json({ error }, { status, headers });
function validDate(value) {
  if (!/^\d{4}-\d\d-\d\d$/.test(value) || value.startsWith('0000')) return false;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export default async request => {
  const writing = request.method === 'POST' || request.method === 'PATCH';
  if (!writing && request.method !== 'GET') return fail('Method not allowed.', 405);
  const denied = await requireAdmin(request, { checkOrigin: writing });
  if (denied) return denied;
  try {
    const sql = database();
    if (request.method === 'PATCH') {
      const input = await request.json().catch(() => null);
      if (!agreementIdPattern.test(input?.id)) return fail('Invalid agreement ID.');
      let title;
      try { title = normalizeAgreementTitle(input.title ?? ''); }
      catch (error) { return fail(error.message); }
      const [saved] = await sql`UPDATE agreement_documents SET title = ${title}
        WHERE id = ${input.id} RETURNING id, title`;
      return saved ? Response.json(saved, { headers }) : fail('Imported agreement not found.', 404);
    }
    if (!writing) {
      const params = new URL(request.url).searchParams;
      const id = params.get('id');
      if (!agreementIdPattern.test(id)) return fail('Invalid agreement ID.');
      const [file] = await sql`SELECT pdf FROM agreement_documents WHERE id = ${id}`;
      if (!file) return fail('Document not found.', 404);
      const mode = params.has('download') ? 'attachment' : 'inline';
      return new Response(file.pdf, { headers: {
        ...headers, 'Content-Type': 'application/pdf', 'X-Content-Type-Options': 'nosniff',
        'Content-Disposition': mode + '; filename="agreement-' + id + '.pdf"',
        'Cross-Origin-Resource-Policy': 'same-origin', 'X-Frame-Options': 'SAMEORIGIN',
      } });
    }
    const form = await request.formData().catch(() => null);
    if (!form) return fail('Choose a PDF to import.');
    const { organizationId, contactId, signedOn, startDate, endDate, notes = '', pdf } = Object.fromEntries(form);
    if (!agreementIdPattern.test(organizationId) || (contactId && !agreementIdPattern.test(contactId))) {
      return fail('Select an organization and a matching contact.');
    }
    let title;
    try { title = normalizeAgreementTitle(form.get('title')); }
    catch (error) { return fail(error.message); }
    if (!validDate(signedOn) || !validDate(startDate) || (endDate && (!validDate(endDate) || endDate < startDate))) {
      return fail('Enter valid dates with the end on or after the start.');
    }
    if (typeof notes !== 'string' || notes.length > 5000) return fail('Use at most 5,000 characters for notes.');
    if (!pdf?.size || pdf.size > 4000000) return fail('Choose a PDF up to 4 MB.');
    const bytes = Buffer.from(await pdf.arrayBuffer());
    try {
      if (!bytes.subarray(0, 5).equals(Buffer.from('%PDF-'))) throw new Error();
      const doc = await PDFDocument.load(bytes, { updateMetadata: false });
      if (!doc.getPageCount()) throw new Error();
    } catch { return fail('Choose a readable, unencrypted PDF.'); }
    const [saved] = await sql`
      INSERT INTO agreement_documents (organization_id, contact_id, client_name, title, signed_on, start_date, end_date, notes, pdf)
      SELECT o.id, c.id, coalesce(nullif(trim(concat_ws(' ', c.first_name, c.last_name)), ''), c.email, ''),
             ${title}, ${signedOn}, ${startDate}, ${endDate || null}, ${notes.trim()}, ${bytes}
      FROM organizations o LEFT JOIN audience_contacts c ON c.organization_id = o.id AND c.id = ${contactId || null}
      WHERE o.id = ${organizationId} AND (${contactId || null}::uuid IS NULL OR c.id IS NOT NULL)
      RETURNING id`;
    return saved ? Response.json(saved, { status: 201, headers }) : fail('Choose a valid organization and matching contact.');
  } catch (error) {
    console.error('Agreement document request failed', error.code || error.name);
    return fail('Unable to access the agreement document. Please try again.', 500);
  }
};
