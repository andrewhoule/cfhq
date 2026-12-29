{% set detailControl = "box-border min-w-0 w-full rounded-md border border-solid border-[#a5a5a5] bg-white px-2.75 py-2.25 font-admin-body text-base font-normal text-admin-navy" %}
<label class="grid gap-1.25 font-semibold" for="project-title">
  <span>Project Name <span class="text-admin-alert" aria-hidden="true">*</span></span>
  <input class="{{ detailControl }}" id="project-title" name="name" autocomplete="off" required maxlength="120" pattern=".*\S.*">
</label>
<label class="grid min-w-0 gap-1.25 font-semibold">Organization
  <select class="{{ detailControl }}" name="organizationId">
    <option value="">Choose a Contact Directly</option>
  </select>
</label>
<div class="grid min-w-0 gap-1.25 font-semibold">
  <label for="project-contact">Primary Contact <span class="text-admin-alert" aria-hidden="true" data-required-marker>*</span></label>
  <div class="relative min-w-0" data-recipient-picker>
    <input class="{{ detailControl }} pr-10" id="project-contact" name="contact" type="text" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="project-contact-options" placeholder="Search by name or organization" required disabled data-recipient-search>
    <button class="absolute top-0 right-0 grid h-11 w-10 cursor-pointer place-items-center rounded-md text-admin-blue disabled:cursor-default" type="button" aria-label="Browse Contacts" aria-expanded="false" aria-controls="project-contact-options" disabled data-recipient-toggle>
      <svg class="size-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
    </button>
    <div class="relative mt-1 rounded-md border border-admin-border bg-white text-base font-normal shadow-lg" hidden data-recipient-menu>
      <ul class="m-0 max-h-48 list-none overflow-y-auto rounded-md p-0 [&>li]:cursor-pointer [&>li]:px-3 [&>li]:py-2 [&>li:hover]:bg-admin-khaki [&>li[aria-selected=true]]:bg-admin-khaki" id="project-contact-options" role="listbox" aria-label="Contacts" data-recipient-options></ul>
      <p class="m-0 px-3 py-2" role="status" hidden data-recipient-no-results>No matching contacts.</p>
    </div>
  </div>
</div>
<label class="grid gap-1.25 font-semibold" for="project-budget">
  <span>Time Budgeted <span class="font-normal text-admin-navy/70">(hours)</span></span>
  <input class="{{ detailControl }}" id="project-budget" name="budgetedHours" type="number" min="0" step="any" inputmode="decimal" placeholder="Total expected hours">
</label>
<div class="grid justify-items-start gap-1.25 font-semibold">
  <label for="project-color-toggle">Project Color</label>
  <button type="button" id="project-color-toggle" aria-expanded="false" aria-controls="project-palette"
    class="size-10 cursor-pointer rounded-md ring-1 ring-inset ring-black/15 hover:outline-2 hover:outline-offset-2 hover:outline-admin-blue"></button>
  <div id="project-palette" class="mt-1 max-w-full rounded-lg border border-admin-border bg-white p-3" hidden>
    <div class="grid grid-cols-3 gap-2.5" role="group" aria-label="Preset Colors">
      {% for name, hex in { "Teal": "#0f766e", "Blue": "#2563eb", "Purple": "#7c3aed", "Green": "#15803d", "Amber": "#d97706", "Orange": "#ea580c", "Red": "#dc2626", "Pink": "#db2777", "Slate": "#475569" } %}
        <button type="button" aria-label="{{ name }}" title="{{ name }}" data-color="{{ hex }}"
          class="grid size-9 cursor-pointer place-items-center rounded-md text-white hover:outline-2 hover:outline-offset-2 hover:outline-admin-blue [&[aria-pressed=false]>svg]:hidden">
          <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>
        </button>
      {% endfor %}
    </div>
    <label class="relative mt-3 flex cursor-pointer items-center justify-center gap-2 rounded-md border border-admin-border py-2 text-sm focus-within:outline-2 focus-within:outline-admin-blue">
      <span class="size-4 rounded-full bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)]"></span>
      Custom Color
      <input class="absolute inset-0 size-full cursor-pointer opacity-0" id="project-color" name="color" type="color" value="#0f766e">
    </label>
  </div>
</div>
<p class="text-admin-alert empty:hidden" role="alert"></p>
<div class="flex flex-wrap justify-end gap-2.5">
  <button class="admin-button admin-button--ghost" type="button" data-cancel-project>Cancel</button>
  <button class="admin-button admin-button--green" type="submit" data-save-project>Save Project</button>
</div>
