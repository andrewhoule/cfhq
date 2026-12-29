import { loadOrganizations } from './organization-fields.js';
import { initOrganizationPicker } from './organization-picker.js';
import { contactOptionLabel } from './contact-picker.js';

export function initAgreementImport(page) {
  const dialog = page.querySelector('[data-import-dialog]');
  const form = dialog.querySelector('form');
  const picker = initOrganizationPicker(page);
  const search = form.querySelector('[data-recipient-search]');
  const toggle = form.querySelector('[data-recipient-toggle]');
  const { contactId, startDate, endDate, pdf } = form.elements;
  const error = form.querySelector('[role="alert"]');
  const cancel = form.querySelector('[data-import-cancel]');
  const save = form.querySelector('[type="submit"]');
  let contacts = [];
  let saving = false;

  function updateContacts() {
    const organizationId = picker.value()?.id;
    contactId.replaceChildren(new Option('No contact', ''));
    for (const person of contacts) {
      if (organizationId && person.organizationId === organizationId) {
        contactId.add(new Option(contactOptionLabel(person), person.id));
      }
    }
    contactId.disabled = contactId.length === 1;
  }
  search.addEventListener('input', updateContacts);
  search.addEventListener('change', updateContacts);
  startDate.addEventListener('change', () => { endDate.min = startDate.value; });
  page.querySelector('[data-import-open]').addEventListener('click', async () => {
    form.reset();
    picker.reset();
    updateContacts();
    endDate.min = '';
    error.textContent = '';
    save.disabled = search.disabled = toggle.disabled = true;
    dialog.showModal();
    try {
      const [organizations, response] = await Promise.all([loadOrganizations(), fetch('/.netlify/functions/contacts')]);
      if (!response.ok) throw new Error();
      const data = await response.json();
      contacts = data.contacts ?? data;
      picker.setChoices(organizations);
      updateContacts();
      save.disabled = false;
    } catch {
      error.textContent = 'Unable to load organizations or contacts. Reopen the dialog to try again.';
    }
  });
  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (save.disabled || !picker.value()) return;
    if (pdf.files[0].size > 4000000) {
      error.textContent = 'Choose a PDF up to 4 MB.';
      return;
    }
    error.textContent = '';
    saving = save.disabled = cancel.disabled = true;
    save.textContent = 'Importing…';
    try {
      const body = new FormData(form);
      body.set('organizationId', picker.value().id);
      const response = await fetch('/.netlify/functions/agreement-documents', { method: 'POST', body });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.id) throw new Error(result.error || 'Unable to import the PDF.');
      location.assign('/maintenance-agreements/detail/?id=' + result.id);
    } catch (cause) {
      error.textContent = cause.message;
      saving = save.disabled = cancel.disabled = false;
      save.textContent = 'Import Agreement';
    }
  });
}
