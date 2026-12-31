{% set field = "min-w-0 w-full rounded-md border border-admin-border bg-white px-3 py-2 font-normal" %}
<dialog data-organization-editor class="audience-edit-modal" aria-labelledby="organization-editor-title">
  <form class="grid gap-4 p-6">
    <h2 class="text-2xl" id="organization-editor-title">Add Organization</h2>
    <fieldset class="grid min-w-0 gap-4 border-0 p-0" data-organization-fields>
      <label class="grid gap-1 font-semibold"><span>Organization Name <span class="text-admin-alert" aria-hidden="true">*</span></span>
        <input class="{{ field }}" name="name" required pattern=".*\S.*" autocomplete="off">
      </label>
      <label class="grid gap-1 font-semibold">Website<input class="{{ field }}" name="website" inputmode="url"></label>
      <label class="grid gap-1 font-semibold">Address<textarea class="{{ field }}" name="address" rows="2"></textarea></label>
    </fieldset>
    <div class="grid justify-items-start gap-1.25 font-semibold">
      <label for="organization-color-toggle">Organization Color</label>
      <button type="button" id="organization-color-toggle" aria-expanded="false" aria-controls="organization-palette"
        class="size-10 cursor-pointer rounded-md border border-admin-navy hover:outline-2 hover:outline-offset-2 hover:outline-admin-tangerine"></button>
      <div id="organization-palette" class="mt-1 max-w-full rounded-lg border admin-popover p-3" hidden>
        <div class="grid grid-cols-5 gap-2" role="group" aria-label="Preset Colors">
          {% for name, hex in { "Teal": "#0f766e", "Blue": "#2563eb", "Purple": "#7c3aed", "Green": "#15803d", "Amber": "#d97706", "Orange": "#ea580c", "Red": "#dc2626", "Pink": "#db2777", "Slate": "#475569", "Gray": "#a3a3a3" } %}
            <button type="button" aria-label="{{ name }}" title="{{ name }}" data-color="{{ hex }}"
              class="grid size-9 cursor-pointer place-items-center rounded-md border border-admin-navy text-white hover:outline-2 hover:outline-offset-2 hover:outline-admin-tangerine [&[aria-pressed=false]>svg]:hidden">
              <svg class="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg>
            </button>
          {% endfor %}
        </div>
        <label class="mt-3 grid gap-1 text-sm">Hex Color
          <span class="relative flex items-center font-mono">
            <span class="pointer-events-none absolute left-3 select-none text-admin-muted" aria-hidden="true">#</span>
            <input class="{{ field }} pl-7" id="organization-color" name="color" type="text"
              value="a3a3a3" placeholder="a3a3a3" required maxlength="6" pattern="[0-9a-fA-F]{6}"
              title="Enter six hexadecimal digits, for example a3a3a3" autocomplete="off" spellcheck="false">
          </span>
        </label>
      </div>
    </div>
    <p class="text-admin-alert empty:hidden" role="alert"></p>
    <div class="flex flex-wrap justify-end gap-2">
      <button type="button" data-cancel-organization class="admin-button admin-button--ghost">Cancel</button>
      <button type="submit" class="admin-button admin-button--green">Save Organization</button>
    </div>
  </form>
</dialog>
