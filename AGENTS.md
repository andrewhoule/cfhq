# Project UI conventions

## Styling boundaries

- Keep all styling changes inside the src/admin folder.
- Use Tailwind utility classes in admin templates. Do not add or edit CSS files or style rules outside src/admin.
- Keep admin-specific style sources in src/admin/styles and admin-specific JavaScript in src/admin/js.

## Admin buttons

- When Andrew asks for a “pill button,” use the solid navy button shown by **Save Settings** on `/admin/emails/settings/`. It has a navy background, white text and icon, compact padding, and the site's standard rounded corners. Do not use the public site's beige outlined pill treatment for admin buttons.
- Reuse the Save Settings classes from `src/admin/emails/settings.njk`: `inline-flex cursor-pointer items-center gap-2 bg-admin-blue px-4 py-2 text-sm font-semibold text-white hover:bg-admin-navy disabled:cursor-wait disabled:opacity-55`.
- If using those classes on a page with page-specific button rules, make sure those rules do not override the shared appearance.
- Use Title Case for admin button labels and button accessible names (for example, **Cancel Scheduled Send** and **Send Now**).

## Admin info notes

- Use the shared `.admin-info-note` style for neutral informational notes in admin pages. It uses a subtle blue tint and border, with a blue info icon, so it reads as a note rather than a warning. Keep informational icons inside the note and away from error-status text.

## Admin tables

- Match admin table header styling to the shared admin tables. Use a muted khaki-gray header background and remove the header bottom border.
