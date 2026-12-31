import { effectiveStatus } from './agreement-status.mjs';
import { createCipheriv, createDecipheriv, createHash, createHmac, timingSafeEqual, randomBytes } from "node:crypto";
import { neon } from "@neondatabase/serverless";

export const agreementIdPattern = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i;
export const signingTokenPattern = /^[\w-]{43}$/;
const hashToken = (token) => createHash("sha256").update(token).digest("hex");

const signingTokenKey = () => {
  const key = process.env.AGREEMENT_SIGNING_TOKEN_KEY || "";
  if (!/^[a-f0-9]{64}$/i.test(key)) {
    throw Object.assign(new Error("The agreement signing key is missing or invalid."), {
      code: "AGREEMENT_SIGNING_KEY_INVALID",
    });
  }
  return Buffer.from(key, "hex");
};

const encryptClientToken = (id, token) => {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", signingTokenKey(), nonce);
  cipher.setAAD(Buffer.from(id.toLowerCase()));
  const encrypted = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), encrypted]).toString("base64url");
};

const decryptClientToken = (id, value) => {
  const bytes = Buffer.from(value, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", signingTokenKey(), bytes.subarray(0, 12));
  decipher.setAAD(Buffer.from(id.toLowerCase()));
  decipher.setAuthTag(bytes.subarray(12, 28));
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString("utf8");
};

export const database = () => {
  const { DATABASE_URL, NETLIFY_DEV, NEON_BRANCH } = process.env;
  if (!DATABASE_URL || (NETLIFY_DEV === "true" && NEON_BRANCH !== "development")) {
    throw new Error("Configure the Neon database for this environment.");
  }
  return neon(DATABASE_URL);
};

const summary = (sql) => sql`
  id, title, contact_id AS "contactId", client_name AS "clientName", organization,
  signature, signed_at AS "signedAt", client_signed_at AS "clientSignedAt",
  provider_signature AS "providerSignature", provider_signed_at AS "providerSignedAt",
  start_date::text AS "startDate", end_date::text AS "endDate", website,
  ${effectiveStatus(sql)} AS "effectiveStatus", delivery_status AS "deliveryStatus"
`;

export const listAgreements = () => {
  const sql = database();
  return sql`SELECT ${summary(sql)}, a.organization_id AS "organizationId", signed_on::text AS "signedOn", import_status AS "importStatus",
    (SELECT m.sent_at FROM maintenance_agreements m WHERE m.id = a.id AND a.import_status IS NULL) AS "sentAt",
    (SELECT o.color FROM organizations o WHERE o.id = a.organization_id) AS "organizationColor"
    FROM agreement_directory a ORDER BY created_at DESC`;
};

export const readAgreement = async (id) => {
  const sql = database();
  const [agreement] = await sql`
    SELECT ${summary(sql)}, terms_content AS "termsContent", sent_at AS "sentAt",
      first_viewed_at AS "firstViewedAt", last_viewed_at AS "lastViewedAt"
    FROM maintenance_agreements WHERE id = ${id}
  `;
  return agreement;
};

export const readImportedAgreement = async id => {
  const sql = database();
  const [record] = await sql`
    SELECT a.id, a.title, a.organization, a.client_name AS "clientName", a.import_status AS "importStatus",
           ${effectiveStatus(sql)} AS "effectiveStatus", a.signed_on::text AS "signedOn", a.start_date::text AS "startDate", a.end_date::text AS "endDate"
    FROM agreement_directory a WHERE a.id = ${id} AND a.import_status IS NOT NULL`;
  return record;
};

export const deleteAgreement = async (id) => {
  const sql = database();
  const [agreement] = await sql`
    WITH imported AS (DELETE FROM agreement_documents WHERE id = ${id} RETURNING id),
    native AS (DELETE FROM maintenance_agreements WHERE id = ${id} AND NOT EXISTS (SELECT FROM imported) RETURNING id)
    SELECT id FROM imported UNION ALL SELECT id FROM native
  `;
  return agreement;
};

export const saveAgreementDraft = async ({ id, title, contactId, startDate, endDate, termsContent }) => {
  const sql = database();
  const [agreement] = await sql`
    INSERT INTO maintenance_agreements (id, title, contact_id, organization_id, client_name, client_email, organization,
      website, start_date, end_date, delivery_status, token_hash, terms_content)
    SELECT ${id}, ${title}, id, organization_id,
      COALESCE(NULLIF(trim(concat_ws(' ', first_name, last_name)), ''), NULLIF(organization, ''), trim(email)),
      trim(email), COALESCE(organization, ''), COALESCE(website, ''),
      ${startDate}, ${endDate}, 'draft', NULL, ${JSON.stringify(termsContent)}::jsonb
    FROM audience_contacts WHERE id = ${contactId} AND NULLIF(trim(email), '') IS NOT NULL
    ON CONFLICT (id) DO UPDATE SET
      title = EXCLUDED.title,
      contact_id = EXCLUDED.contact_id,
      organization_id = EXCLUDED.organization_id,
      client_name = EXCLUDED.client_name,
      client_email = EXCLUDED.client_email,
      organization = EXCLUDED.organization,
      website = EXCLUDED.website,
      start_date = EXCLUDED.start_date,
      end_date = EXCLUDED.end_date,
      terms_content = EXCLUDED.terms_content
    WHERE maintenance_agreements.delivery_status = 'draft'
      AND maintenance_agreements.signed_at IS NULL
    RETURNING id, client_name AS "clientName", organization
  `;
  return agreement;
};

const invitationFields = (sql) => sql`
  client_name AS "clientName", client_email AS "clientEmail",
  start_date::text AS "startDate", end_date::text AS "endDate",
  (SELECT c.first_name FROM audience_contacts c
   WHERE c.id = maintenance_agreements.contact_id
     AND trim(c.email) = maintenance_agreements.client_email) AS "firstName"
`;

export const createAgreement = async ({ id, title, contactId, startDate, endDate, termsContent }, clientToken, providerToken) => {
  const sql = database();
  const [agreement] = await sql`
    INSERT INTO maintenance_agreements (id, title, contact_id, organization_id, client_name, client_email, organization,
      website, start_date, end_date, delivery_status, token_hash, client_token_encrypted, provider_token_hash, terms_content)
    SELECT ${id}, ${title}, id, organization_id,
      COALESCE(NULLIF(trim(concat_ws(' ', first_name, last_name)), ''), NULLIF(organization, ''), trim(email)),
      trim(email), COALESCE(organization, ''),
      COALESCE(website, ''), ${startDate}, ${endDate}, 'unconfirmed', ${hashToken(clientToken)}, ${encryptClientToken(id, clientToken)}, ${hashToken(providerToken)}, ${JSON.stringify(termsContent)}::jsonb
    FROM audience_contacts WHERE id = ${contactId} AND NULLIF(trim(email), '') IS NOT NULL
    ON CONFLICT (id) DO UPDATE SET
      title = EXCLUDED.title,
      contact_id = EXCLUDED.contact_id,
      organization_id = EXCLUDED.organization_id,
      client_name = EXCLUDED.client_name,
      client_email = EXCLUDED.client_email,
      organization = EXCLUDED.organization,
      website = EXCLUDED.website,
      start_date = EXCLUDED.start_date,
      end_date = EXCLUDED.end_date,
      delivery_status = 'unconfirmed',
      token_hash = EXCLUDED.token_hash,
      client_token_encrypted = EXCLUDED.client_token_encrypted,
      provider_token_hash = EXCLUDED.provider_token_hash,
      signature = NULL,
      signed_at = NULL,
      client_signed_at = NULL,
      provider_signature = NULL,
      provider_signed_at = NULL,
      terms_content = EXCLUDED.terms_content
    WHERE maintenance_agreements.delivery_status = 'draft'
      AND maintenance_agreements.signed_at IS NULL
    RETURNING id, ${invitationFields(sql)}, organization
  `;
  return agreement;
};

// Keep contact dates atomic with the send or signature. A late signature on
// an older agreement must not replace the dates of a newer renewal.
const updateAgreementAndContact = (sql, update, fields) => sql`
  WITH changed AS (
    ${update}
    RETURNING *
  ), synced AS (
    UPDATE audience_contacts c SET
      maintenance_agreement_sent_on = (a.sent_at AT TIME ZONE 'America/New_York')::date,
      maintenance_agreement_ends_on = CASE
        WHEN a.signed_at IS NOT NULL AND a.signature IS NOT NULL AND a.provider_signature IS NOT NULL
        THEN a.end_date ELSE c.maintenance_agreement_ends_on END
    FROM changed a
    WHERE c.id = a.contact_id AND NOT EXISTS (
      SELECT 1 FROM maintenance_agreements newer
      WHERE newer.contact_id = a.contact_id AND newer.id <> a.id
        AND newer.delivery_status IN ('sent', 'signed')
        AND (COALESCE(newer.sent_at, newer.created_at), newer.created_at, newer.id)
          > (a.sent_at, a.created_at, a.id)
    )
  )
  SELECT ${fields} FROM changed AS maintenance_agreements
`;

export const markAgreementSent = (id) => {
  const sql = database();
  return updateAgreementAndContact(sql, sql`
    UPDATE maintenance_agreements
    SET sent_at = COALESCE(sent_at, now()),
      delivery_status = CASE WHEN signed_at IS NULL THEN 'sent' ELSE delivery_status END
    WHERE id = ${id} AND delivery_status <> 'draft'
  `, sql`id`);
};

export const readSignableAgreement = async (token) => {
  const sql = database();
  const [agreement] = await sql`
    SELECT client_name AS "clientName", organization, website,
      start_date::text AS "startDate", end_date::text AS "endDate",
      terms_content AS "termsContent", signature AS "clientSignature",
      client_signed_at AS "clientSignedAt", provider_signature AS "providerSignature",
      provider_signed_at AS "providerSignedAt",
      CASE WHEN token_hash = ${hashToken(token)} THEN 'client' ELSE 'provider' END AS "signerRole",
      CASE WHEN token_hash = ${hashToken(token)} THEN client_name ELSE 'Andrew Houle' END AS "signerName"
    FROM maintenance_agreements
    WHERE (
      (token_hash = ${hashToken(token)} AND signature IS NULL)
      OR (provider_token_hash = ${hashToken(token)} AND provider_signature IS NULL)
    )
  `;
  return agreement;
};

export const recordAgreementView = async token => {
  const sql = database();
  const [view] = await sql`
    UPDATE maintenance_agreements
      SET first_viewed_at = coalesce(first_viewed_at, now()), last_viewed_at = now()
      WHERE token_hash = ${hashToken(token)} AND signature IS NULL AND delivery_status <> 'draft'
      RETURNING id, first_viewed_at = last_viewed_at AS first`;
  return view;
};

export const signAgreement = async (token) => {
  const sql = database();
  const [agreement] = await updateAgreementAndContact(sql, sql`
    UPDATE maintenance_agreements SET
      sent_at = COALESCE(sent_at, created_at),
      signature = CASE WHEN token_hash = ${hashToken(token)} THEN client_name ELSE signature END,
      client_signed_at = CASE WHEN token_hash = ${hashToken(token)} THEN now() ELSE client_signed_at END,
      token_hash = CASE WHEN token_hash = ${hashToken(token)} THEN NULL ELSE token_hash END,
      client_token_encrypted = CASE WHEN token_hash = ${hashToken(token)} THEN NULL ELSE client_token_encrypted END,
      provider_signature = CASE WHEN provider_token_hash = ${hashToken(token)} THEN 'Andrew Houle' ELSE provider_signature END,
      provider_signed_at = CASE WHEN provider_token_hash = ${hashToken(token)} THEN now() ELSE provider_signed_at END,
      provider_token_hash = CASE WHEN provider_token_hash = ${hashToken(token)} THEN NULL ELSE provider_token_hash END,
      signed_at = CASE
        WHEN (signature IS NOT NULL OR token_hash = ${hashToken(token)})
          AND (provider_signature IS NOT NULL OR provider_token_hash = ${hashToken(token)})
          THEN COALESCE(signed_at, now())
        WHEN token_hash = ${hashToken(token)} AND provider_token_hash IS NULL THEN now()
        ELSE NULL
      END,
      delivery_status = CASE
        WHEN (signature IS NOT NULL OR token_hash = ${hashToken(token)})
          AND (provider_signature IS NOT NULL OR provider_token_hash = ${hashToken(token)})
          THEN 'signed'
        WHEN token_hash = ${hashToken(token)} AND provider_token_hash IS NULL THEN 'signed'
        ELSE 'sent'
      END
    WHERE (token_hash = ${hashToken(token)} AND signature IS NULL)
      OR (provider_token_hash = ${hashToken(token)} AND provider_signature IS NULL)
  `, sql`
    id, title, ${invitationFields(sql)},
      signature AS "clientSignature", client_signed_at AS "clientSignedAt",
      provider_signature AS "providerSignature", provider_signed_at AS "providerSignedAt",
      delivery_status AS "deliveryStatus", signed_at AS "signedAt"
  `);
  return agreement;
};

export const signAgreementAsProvider = async (id) => {
  const sql = database();
  const [agreement] = await updateAgreementAndContact(sql, sql`
    UPDATE maintenance_agreements SET
      sent_at = COALESCE(sent_at, created_at),
      provider_signature = 'Andrew Houle',
      provider_signed_at = now(),
      signed_at = CASE WHEN signature IS NOT NULL THEN now() ELSE signed_at END,
      delivery_status = CASE WHEN signature IS NOT NULL THEN 'signed' ELSE delivery_status END
    WHERE id = ${id}
      AND delivery_status IN ('unconfirmed', 'sent')
      AND signed_at IS NULL
      AND provider_signature IS NULL
  `, sql`
    id, title, contact_id AS "contactId", ${invitationFields(sql)},
      organization, website, ${effectiveStatus(sql)} AS "effectiveStatus",
      terms_content AS "termsContent", signature, client_signed_at AS "clientSignedAt",
      provider_signature AS "providerSignature", provider_signed_at AS "providerSignedAt",
      signed_at AS "signedAt", sent_at AS "sentAt", delivery_status AS "deliveryStatus",
      first_viewed_at AS "firstViewedAt", last_viewed_at AS "lastViewedAt"
  `);
  return agreement;
};

export const getOrIssueClientSigningToken = async (id) => {
  const sql = database();
  const token = randomBytes(32).toString("base64url");
  const encrypted = encryptClientToken(id, token);
  // Concurrent requests retain the first token stored for a legacy agreement.
  const [agreement] = await sql`
    UPDATE maintenance_agreements SET
      token_hash = CASE WHEN client_token_encrypted IS NULL THEN ${hashToken(token)} ELSE token_hash END,
      client_token_encrypted = COALESCE(client_token_encrypted, ${encrypted})
    WHERE id = ${id}
      AND delivery_status IN ('unconfirmed', 'sent')
      AND signature IS NULL
      AND signed_at IS NULL
    RETURNING ${invitationFields(sql)},
      client_token_encrypted AS "encryptedToken", token_hash AS "tokenHash"
  `;
  if (!agreement) return;

  const { encryptedToken, tokenHash, ...invitation } = agreement;
  const clientToken = decryptClientToken(id, encryptedToken);
  if (!signingTokenPattern.test(clientToken) || hashToken(clientToken) !== tokenHash) {
    throw new Error("The stored client signing link could not be verified.");
  }
  return { clientToken, ...invitation, replaced: encryptedToken === encrypted };
};

// Bind the download to this signing event, independently of the one-use signing links.
const pdfMac = payload => createHmac("sha256", signingTokenKey())
  .update(`completed-agreement-pdf:${payload}`).digest("base64url");

export const agreementPdfToken = agreement => {
  const payload = `${agreement.id}.${new Date(agreement.signedAt).getTime()}`;
  return `${payload}.${pdfMac(payload)}`;
};

export const readCompletedAgreement = async token => {
  const [id, timestamp, mac, extra] = token.split(".");
  if (extra !== undefined || !agreementIdPattern.test(id) || !/^\d{13}$/.test(timestamp)
    || !signingTokenPattern.test(mac)) return null;
  if (!timingSafeEqual(Buffer.from(mac), Buffer.from(pdfMac(`${id}.${timestamp}`)))) return null;
  const agreement = await readAgreement(id);
  if (agreement?.deliveryStatus !== "signed" || !agreement.signature || !agreement.providerSignature
    || new Date(agreement.signedAt).getTime() !== Number(timestamp)) return null;
  return agreement;
};
