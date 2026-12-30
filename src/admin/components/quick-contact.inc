  <dialog class="{{ timerModal or 'audience-edit-modal' }}" aria-labelledby="quick-contact-heading" data-contact-dialog>
    <form class="grid gap-4{% if not timerModal %} p-6{% endif %}">
      <h2 class="text-3xl" id="quick-contact-heading">Create Contact</h2>
      <div class="grid min-w-0 gap-4 sm:grid-cols-2">
        <label class="grid min-w-0 gap-1.25 font-semibold">First Name
          <input class="{{ control }}" name="firstName" autocomplete="given-name">
        </label>
        <label class="grid min-w-0 gap-1.25 font-semibold">Last Name
          <input class="{{ control }}" name="lastName" autocomplete="family-name">
        </label>
      </div>
      <label class="grid min-w-0 gap-1.25 font-semibold">
        <span>Email <span class="text-admin-alert" aria-hidden="true">*</span></span>
        <input class="{{ control }}" name="email" type="email" autocomplete="email" required>
      </label>
      <label class="grid min-w-0 gap-1.25 font-semibold">Organization
        <input class="{{ control }}" name="organization" list="quick-organizations" autocomplete="off" placeholder="Choose or type a new name">
        <datalist id="quick-organizations"></datalist>
      </label>
      <label class="grid min-w-0 gap-1.25 font-semibold">Website
        <input class="{{ control }}" name="website" type="text" inputmode="url" autocomplete="url">
      </label>
      <p class="text-admin-alert empty:hidden" role="alert"></p>
      <div class="flex flex-wrap justify-end gap-2.5">
        <button class="admin-button admin-button--ghost" type="button" data-cancel-contact>Cancel</button>
        <button class="admin-button admin-button--green" type="submit">Create Contact</button>
      </div>
    </form>
  </dialog>
