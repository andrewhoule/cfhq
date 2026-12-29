{% set control = "w-full min-w-0 rounded-md border border-admin-border bg-white px-3 py-2 font-normal" %}
<dialog class="audience-edit-modal" aria-labelledby="import-title" data-import-dialog>
  <form class="grid gap-4 p-6 [&_label]:grid [&_label]:gap-1 [&_label]:font-semibold">
    <h2 class="text-2xl" id="import-title">Import Signed Agreement</h2>
    <label><span>Agreement Title <span class="text-admin-alert">*</span></span>
      <input class="{{ control }}" name="title" maxlength="120" required>
    </label>
    <label><span>Organization <span class="text-admin-alert">*</span></span>
      <select class="{{ control }}" name="organizationId" required><option value="">Choose an organization</option></select>
    </label>
    <label>Client Contact
      <select class="{{ control }}" name="contactId" disabled><option value="">No contact</option></select>
    </label>
    <label><span>Signed PDF <span class="text-admin-alert">*</span> <span class="font-normal">(up to 4 MB)</span></span>
      <input class="{{ control }} file:mr-3 file:cursor-pointer" type="file" name="pdf" accept=".pdf,application/pdf" required>
    </label>
    <div class="grid gap-3 sm:grid-cols-3">
      <label><span>Date Signed <span class="text-admin-alert">*</span></span><input class="{{ control }}" type="date" name="signedOn" required></label>
      <label><span>Start Date <span class="text-admin-alert">*</span></span><input class="{{ control }}" type="date" name="startDate" required></label>
      <label>End Date<input class="{{ control }}" type="date" name="endDate"></label>
    </div>
    <label>Notes<textarea class="{{ control }}" rows="2" name="notes" maxlength="5000"></textarea></label>
    <p class="empty:hidden text-admin-alert" role="alert"></p>
    <div class="flex flex-wrap justify-end gap-2">
      <button class="admin-button admin-button--ghost" type="button">Cancel</button>
      <button class="admin-button admin-button--green" type="submit">Import Agreement</button>
    </div>
  </form>
</dialog>
