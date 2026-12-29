{% set field = "min-w-0 w-full rounded-md border border-admin-border bg-white px-3 py-2 font-normal" %}
<dialog data-organization-editor class="audience-edit-modal" aria-labelledby="organization-editor-title">
  <form class="grid gap-4 p-6">
    <h2 class="text-2xl" id="organization-editor-title">Add Organization</h2>
    <label class="grid gap-1 font-semibold"><span>Organization Name <span class="text-admin-alert" aria-hidden="true">*</span></span>
      <input class="{{ field }}" name="name" required pattern=".*\S.*" autocomplete="off">
    </label>
    <label class="grid gap-1 font-semibold">Website<input class="{{ field }}" name="website" inputmode="url"></label>
    <label class="grid gap-1 font-semibold">Address<textarea class="{{ field }}" name="address" rows="2"></textarea></label>
    <p class="text-admin-alert empty:hidden" role="alert"></p>
    <div class="flex flex-wrap justify-end gap-2">
      <button type="button" class="admin-button admin-button--ghost">Cancel</button>
      <button type="submit" class="admin-button admin-button--green">Save Organization</button>
    </div>
  </form>
</dialog>
