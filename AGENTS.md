# Project UI conventions

## Styling boundaries

- Keep all styling changes inside the src/admin folder.
- Use Tailwind utility classes in admin templates. Do not add or edit CSS files or style rules outside src/admin.
- Keep admin-specific style sources in src/admin/styles and admin-specific JavaScript in src/admin/js.

## Admin buttons

- When Andrew asks for a “pill button,” use the default solid navy admin button. It has a navy background, white text and icon, compact padding, and the site's standard rounded corners. Do not use the public site's beige outlined pill treatment for admin buttons.
- Use the shared `admin-button` class from `src/admin/styles/buttons.css` for standard actions. Add `admin-button--green` for Add, Create, Send, Schedule and primary green save actions such as **Save Settings**, `admin-button--ghost` for Cancel and secondary actions, or `admin-button--danger` for destructive actions.
- Keep paired buttons the same height, padding, font size and radius. Use the default 36px size in forms and dialogs. Reserve `admin-button--toolbar` (44px) for list actions alongside filters. Keep icon-only controls and inline links distinct.
- Update shared styles instead of repeating button utilities or adding page-specific overrides.
- Use Title Case for admin button labels and button accessible names (for example, **Cancel Scheduled Send** and **Send Now**).

## Admin inline links

- Use `admin-inline-link` for inline text links throughout the admin. Keep them turquoise, underlined, and 400 weight, with a 200ms transition to orange on hover and keyboard focus. Let nested labels inherit the link color, including project names beside colored dots.

## Admin loaders

- Use the shared `adminListLoader` macro from `components/_admin-list-loader.njk` for all admin page and data loaders, including filter reloads. Pass a short loading message and hide the loader when loading finishes or fails.

## Admin info notes

- Use the shared `.admin-info-note` style for neutral informational notes in admin pages. It uses a subtle blue tint and border, with a blue info icon, so it reads as a note rather than a warning. Keep informational icons inside the note and away from error-status text.

## Admin tables

- Use `admin-table` on every admin data table with a plain `<thead>` and `<th>` cells. Keep header styling in `src/admin/styles/admin-table.css` so new tables automatically match Contacts and Organizations.

## Admin filters

- Keep filter controls consistent across admin list pages. Use the shared `.audience-filters` wrapper and the shared search and select styles from `src/admin/styles/contacts.css`.
- Use the shared muted khaki-gray background (`#e5ded7`), `py-2` padding, and no bottom border. Avoid page-specific header overrides.

## Admin labels

- Keep labels consistent throughout the admin. Match the Tags and Email Subscription labels on Contact details using `text-[#5a5a5a] text-[0.78rem] font-bold tracking-[0.05em] uppercase` with a small gap before the value.

## Admin agreement statuses

- Render agreement statuses consistently throughout the admin using the shared status badge styles from `src/admin/styles/contact-detail.css`.

## Admin modals

- Center admin modals horizontally and vertically over the standard dark overlay. Use a native `<dialog class="audience-edit-modal">` with `showModal()` and the shared `::backdrop` styles in `src/admin/styles/contacts.css`. Keep these rules available across admin pages.

## Editable admin titles

- Match the Create Email heading in `src/admin/emails/manage.njk`. Keep the title directly editable in an auto-sizing heading input with a red required marker and adjacent pencil that focuses and selects the title. Use `initEditableHeading` from `src/admin/js/template-name.js` and a separate header save action that stays disabled until the edit is valid and changed.
