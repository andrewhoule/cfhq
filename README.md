# Craft and Function HQ

Standalone clone of the Craft and Function admin. Login is at `/` and the dashboard is at `/dashboard/`. Netlify redirects old `/admin/` page links. The public maintenance agreement signing route is unchanged. The Netlify `/feed.xml` proxy reads the public site's current RSS feed.

The copied local `.env` uses the existing Neon development branch and local SMTP transport. The clone and original therefore share development data. Trust `http://localhost:8890` in Neon Auth before signing in. This project has no copied Netlify site link. Link it to its own Netlify project when deploying. Configure the HQ origin and production environment for that project, and coordinate the email and reminder schedules with the original site before enabling production deployment.

## Frontend Details

* Uses Eleventy
* With Nunjuck Templates

## CSS Details
* CSS minification, apply, imports, and nesting handled via PostCSS
* Add your styles to directories and files inside of `src/assets/css` and import them in `src/assets/css/styles.css`

## JS Details
* Minification and bundling via Eleventy
* Add partials to `src/assets/js`
* Include them in `src/scripts.njk

## Admin setup

Neon stores the audience and authenticates admins. Audience edits, campaign
recipient selection, and maintenance reminders use the same database.

### Admin two-factor authentication

Local sign-in with `npm start` requires a Neon password and an allowlisted
admin ID. HQ skips 2FA only on loopback addresses when Netlify Dev is running
with `NEON_BRANCH=development`. No local 2FA key or enrollment is needed.

Production and hosted previews require 2FA. Before deploying, apply
`db/migrations/009_admin_two_factor.sql` to that environment's database using
the same owner role as the Functions. Set `ADMIN_2FA_KEY` to the output of
`openssl rand -hex 32` in Netlify Functions secrets.
Use a separate key for each environment and keep it backed up. Changing the
key makes existing authenticator secrets unreadable.

1. Sign in with an allowlisted Neon account.
2. Run `npm run setup-2fa` in a private terminal with that environment's
   `ADMIN_2FA_KEY` and `NEON_ADMIN_USER_IDS`. Shell variables override the local
   development defaults. Give each verified admin only their own setup code.
   Codes last 15–30 minutes and only work before enrollment.
3. Enter the matching code, scan the QR code in an authenticator app, and
   confirm the six-digit code. Save the eight single-use recovery codes offline.

By default, HQ requires a new second factor after 12 hours or when the Neon
session ends. **Remember this device** skips that prompt for the
same account in this browser for 30 days from verification. Sign-out ends the
session but preserves this choice. Clear site cookies to forget the browser.
A valid allowlisted Neon session is always required. Replacing the authenticator
revokes remembered devices. Password resets leave 2FA in place.

If a device is lost, use a recovery code. To replace the device, verify
the admin's identity, revoke their Neon sessions, and remove only their row
from `hq_admin_factors` before repeating enrollment. Other applications sharing
the Neon database must enforce their own access checks.

Run `node --env-file=.env tests/admin-factor.test.mjs` against development
to test with a temporary factor record. The test mocks Neon sign-in.

### Local development

Link the Netlify project, check out the Neon development branch, and start the
admin through Netlify Dev:

```sh
npx netlify login
npx netlify link
neon checkout development --create
npm start
```

The Neon checkout populates `DATABASE_URL`, `NEON_BRANCH`, and
`NEON_AUTH_BASE_URL` in the local `.env`. For a fresh branch, apply
`db/migrations/001_create_contacts.sql` if the contacts table is absent.
Set a local `NEON_AUTH_COOKIE_SECRET` of at least 32 characters and put your Neon
development user ID in `NEON_ADMIN_USER_IDS`. The development account signup is
available from the admin login. Trust `http://localhost:8890` in development Neon Auth.

Run `npm start` to open [the local admin](http://localhost:8890/).
Netlify Dev runs Eleventy on port 8090 and serves the admin and its Netlify
Functions on port 8890.

### Production

Set `DATABASE_URL` to the pooled Neon production connection string and
`NEON_AUTH_BASE_URL` to the production Auth endpoint. Set
`NEON_AUTH_COOKIE_SECRET` to a secret of at least 32 characters and
`NEON_ADMIN_USER_IDS` to a comma-separated list of production Neon user IDs.
Supply these in the Netlify Production context with Functions access and
redeploy after changing them. Deploy previews that need admin data should use
their own Neon configuration.

Add the live site origin to the production Neon Auth trusted domains, configure
the email provider for password reset codes, and keep public signup disabled.
Create production users directly in Neon. To set their password, users choose
**Forgot your password?** on the admin login page and enter the emailed code.

To mark a contact unsubscribed, edit the contact in **Admin → Audience** and
check **Unsubscribed**.

To switch to a project owned by another Netlify account:

```sh
npx netlify unlink
npx netlify logout
npx netlify login
npx netlify link
```

Use `npx netlify status` to confirm the active account and linked project.
The `npm start` command starts Netlify Dev and Eleventy, waits for the
Netlify Dev proxy, and opens the local admin automatically.

# Latest Post Email
* Admin email: add `RSS_URL`, `MAILJET_API_KEY`, `MAILJET_SECRET_KEY`, `SITE_URL`
* Run `npm run mailhog` to restart MailHog and open its web interface. It uses
  `127.0.0.1:1026` for SMTP automatically and selects the first available web
  port starting at 8026. Set `MAILHOG_HTTP_PORT` or `MAILHOG_SMTP_PORT` to use
  specific ports; if you change the SMTP port, also set it in the local `.env`.
* Neon Auth sends password-reset codes from its hosted email service.

## Audience emails

Open **Emails** from the admin dashboard and set the sender defaults under
**Settings**. With `EMAIL_CAMPAIGN_STORAGE=neon`, campaigns and sender
settings use the same Neon database as the audience. Delivery
uses `MAILJET_API_KEY` and `MAILJET_SECRET_KEY` from the Functions environment
and requires a From address verified in Mailjet. To view production campaigns,
sign in on the live site with your production Neon account.

The campaign scheduler runs once per minute on the published Netlify deploy
and sends up to 50 individual messages per run. **Send now** submits the first
batch immediately. In Neon mode, Netlify Blobs holds the next-send timestamp.
The scheduler checks that timestamp before querying Neon and reconciles it
against Neon about once an hour. Netlify Dev does not run the schedule
automatically.

### Initialize development storage

```sh
node --env-file=.env scripts/migrate-email-campaigns.mjs --empty-development
```

Set `EMAIL_CAMPAIGN_STORAGE=neon` in the local `.env` and restart Netlify Dev.
The initializer refuses to overwrite existing data.

### Migrate production from Netlify Blobs

1. Publish this code with `EMAIL_CAMPAIGN_STORAGE=migrate` in the production
   Functions environment. The admin can still read the legacy records, and
   email changes and scheduled sends are paused. Wait at least two minutes for
   any previous invocations to finish.
2. Run `node scripts/migrate-email-campaigns.mjs --import-blobs` with
   `NETLIFY_SITE_ID`, `NETLIFY_AUTH_TOKEN`, and the production branch's direct
   `DATABASE_URL_UNPOOLED` supplied to that process. The script applies the
   schema, copies the complete campaign state, verifies it against the source,
   and initializes the scheduler timestamp. It preserves the source blob.
3. Set `EMAIL_CAMPAIGN_STORAGE=neon` in the production Functions environment
   and publish. Verify the campaign list, sender settings, and queued sends.
   Scope the setting to production so preview deploys do not share the queue.

### Sync production data into development

Set `PRODUCTION_SYNC_DATABASE_URL` in the local `.env` to a production Neon
read-only connection. Contacts and Emails use `SELECT` on
`public.audience_contacts` and `public.email_campaign_state`. For Agreements
and Agreement Templates, grant the sync role only the columns listed in
`db/maintenance-sync-reader.sql`. Production signing tokens and hashes are
excluded. Restart Netlify Dev, sign in as a development admin, and choose
**Sync From Production** above **Log Out** in the sidebar. After confirmation,
contacts, organizations, campaigns, sender settings, agreements (including imported
PDFs), agreement templates, projects, and time entries are
replaced together in one development transaction. The page reloads on success.
This requires `EMAIL_CAMPAIGN_STORAGE=neon`.
Use **Send Test** to deliver a message from a development admin configured for
sync. The campaign scheduler skips Netlify Dev.

## Projects and time tracking

After the contacts table exists, apply `db/migrations/013_create_projects.sql`,
`db/migrations/014_project_budget.sql`, `db/migrations/015_time_entries.sql`, and
`db/migrations/016_project_color.sql`
in order in each environment. Run `db/time-sync-reader.sql` on production to
grant the sync reader access to these columns. Sync replaces local projects
and time entries, including running timers, in the same transaction as contacts.
Timers belong to the admin who started them. A copied timer retains its source
user ID and never updates the production timer.

## Organizations

After migrations 001–016, run `db/migrations/017_organizations.sql` once in a
transaction on each target database before deploying this version. Take a
backup branch before a production migration. Switching Git branches leaves
the database unchanged. For a production sync source, also apply
`db/organization-sync-reader.sql` after the migration. Until the source is
migrated, sync keeps development organizations and links imported records by
name. After migration, sync replaces organizations with the source records.

Before deploying organization colors, apply migrations 018 and 019 in order
in a transaction. The latest updated project supplies the initial color.
The former default teal becomes medium gray (#808080). After deploying the
updated functions, run 020 in a transaction to archive the project colors
and remove the old column. Apply the organization sync grants after 018.
Apply 021 to lighten the default gray and existing #808080 swatches to #a3a3a3.

Open **Organizations** to add or edit an organization and see
its members, projects, completed time, and agreements. Contact forms suggest
existing names and create new ones on save. Names match exactly after trimming
outer spaces. Review possible duplicates in the directory. Individual contacts
can leave the organization blank.

Projects can have an organization, a contact, or both. Changing a contact's
membership leaves existing project ownership intact. Edit the project to
change its primary contact. Agreements use the company recorded at issuance.
Renaming an organization updates the contact directory and leaves agreement
text, signatures, and signing links intact.

## Agreement templates

Apply `db/migrations/010_agreement_templates.sql` and then
`db/migrations/011_default_agreement_template.sql` on each branch before deploying.
The orange star marks the shared default. Select another star to change it.
New agreements start with a copy of the selected terms. Existing drafts and
sent agreements retain their saved terms. Choose another default before deleting
the current one.

## Maintenance agreement reminders

**Maintenance Agreements** in the admin lets you choose a contact, edit and
preview the agreement, email separate signing links to the contact and Craft
and Function, and view both cursive signatures on the saved agreement. Apply
`db/migrations/003_create_maintenance_agreements.sql`,
`db/migrations/004_add_maintenance_agreement_terms.sql`,
`db/migrations/005_add_maintenance_agreement_drafts.sql`,
`db/migrations/006_maintenance_agreement_countersignatures.sql`,
`db/migrations/007_reusable_client_signing_links.sql`,
`db/migrations/008_add_maintenance_agreement_sent_at.sql`, and
`db/migrations/012_agreement_title.sql` on each Neon
branch where you use the workflow. Agreement terms, drafts, signer tokens, and
signatures are stored in Neon. Each party signs with a single click, and each
signing link can be used once. MailHog captures both signing emails and
signature notifications in development. Deployed sites send one email to the
contact and one to `andrew@craftandfunction.com`.

Set `AGREEMENT_SIGNING_TOKEN_KEY` in local Netlify Dev and in deployed Netlify
Functions environments. Generate a separate key for each environment with
`openssl rand -hex 32` and retain it across deployments so previously stored
client links remain recoverable. Copy and resend reuse the same link until
the client signs. For agreements sent before migration 007, the first copy
or resend replaces the old link once.

The `maintenance-agreement-reminders` Netlify Function runs daily at 13:00 UTC.
When an audience record's `maintenanceAgreementEndsOn` date is exactly 30 days
away, it sends one summary email through Mailjet to
`andrew@craftandfunction.com`. The recipient is a fixed, non-sensitive value in
the function and does not require a Netlify environment variable. The function
requires the existing `MAILJET_API_KEY` and `MAILJET_SECRET_KEY` variables with
Functions runtime access. Netlify schedules use UTC, so the function runs at
8:00 a.m. EST or 9:00 a.m. EDT.

## Frontend Development

* Pull from repo `git pull origin main`
* Get on the right version of node `nvm use`
* Get frontend dependencies `npm i`
* Start the dev server `npm start`

### Imported signed agreements

Apply `db/migrations/022_imported_agreements.sql` in one transaction before
deploying the agreement and organization functions. In Agreements, use
**Import Signed Agreement** to upload an unencrypted PDF up to 4,000,000
bytes. The date signed is entered manually. Importing does not verify a
signature or send an invitation.

Neon stores the original bytes in `agreement_documents.pdf`. Only the
admin document endpoint serves the files. The directory view contains
metadata only. Imported agreements expire after their end date in New York
and stay active indefinitely when the end date is blank.

After migration 022, reapply `db/maintenance-sync-reader.sql` on production.
**Sync From Production** replaces local imports and their original PDFs.
Save any local-only files you want to keep before syncing. If a file is
missing or changes during transfer, the development transaction rolls back.

### Admin notifications

Apply `db/migrations/023_notifications.sql` in one transaction on each branch
before deploying the matching functions. The migration adds view timestamps
and an empty notification inbox. It does not replay historical signatures.
The owner defaults to the first ID in `NEON_ADMIN_USER_IDS`. If there are
multiple admins, set `NOTIFICATION_OWNER_ID` to Andrew's admin ID in each
environment. The owner receives agreement alerts and reminders for their own
timers at the existing agreement inbox. No new email credentials are needed.

The production Netlify function `send-notifications` checks once per minute.
A four-hour reminder is unique to a running time entry. Stopping it resolves
the reminder and cancels pending retries. Client signing pages report a view
when the loaded document is visible. This records a link opening, not proof
of identity or reading. Admin previews, provider links and imported PDFs do
not create views. First and last view times appear in Eastern time.
Only the first view, a client signature requiring a countersignature and
completion create alerts. A client who signs last produces only completion.

Admin emails are claimed from the inbox with a five-minute lease. Confirmed
sends are marked independently of read state. Failures retry up to six total
attempts. Check function logs and rows with six attempts and no email_sent_at
for delivery problems. The client PDF receipt is sent separately. Dismissed
or resolved alerts are cleaned up after 90 days. Deleting a source record
deletes its alerts. A dismissed running timer retains its key until it stops.

Netlify Dev checks reminders and retries while the admin app is open and
uses MailHog. Production sync replaces the local source records and clears
their alerts. It skips view history and notification state, and suppresses
reminders for copied timers. Run `node --env-file=.env --test tests/notifications.test.mjs`
against a migrated development branch to exercise temporary records with
mocked email delivery.
