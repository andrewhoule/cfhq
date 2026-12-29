import { loadOrganizations, addOrganizationOptions } from './organization-fields.js';
import { contactLabel } from './contact-picker.js';

export function initAgreementImport(page) {
  const dialog = page.querySelector('[data-import-dialog]');
  const form = dialog.querySelector('form');
  const { organizationId, contactId, startDate, endDate, pdf } = form.elements;
  const error = form.querySelector('[role="alert"]');
  const cancel = form.querySelector('[type="button"]');
  const save = form.querySelector('[type="submit"]');
  let contacts = [];
  let saving = false;

  function updateContacts() {
    contactId.replaceChildren(new Option('No contact', ''));
    for (const person of contacts) {
      if (organizationId.value && person.organizationId === organizationId.value) {
        contactId.add(new Option(contactLabel(person), person.id));
      }
    }
    contactId.disabled = contactId.length === 1;
  }
  organizationId.addEventListener('change', updateContacts);
  startDate.addEventListener('change', () => { endDate.min = startDate.value; });
  page.querySelector('[data-import-open]').addEventListener('click', async () => {
    form.reset();
    endDate.min = '';
    error.textContent = '';
    save.disabled = organizationId.disabled = true;
    dialog.showModal();
    try {
      const [organizations, response] = await Promise.all([loadOrganizations(), fetch('/.netlify/functions/contacts')]);
      if (!response.ok) throw new Error();
      const data = await response.json();
      contacts = data.contacts ?? data;
      organizationId.length = 1;
      addOrganizationOptions(organizationId, organizations);
      updateContacts();
      save.disabled = organizationId.disabled = false;
    } catch {
      error.textContent = 'Unable to load organizations or contacts. Reopen the dialog to try again.';
    }
  });
  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (save.disabled) return;
    if (pdf.files[0].size > 4000000) {
      error.textContent = 'Choose a PDF up to 4 MB.';
      return;
    }
    error.textContent = '';
    saving = save.disabled = cancel.disabled = true;
    save.textContent = 'Importing…';
    try {
      const response = await fetch('/.netlify/functions/agreement-documents', { method: 'POST', body: new FormData(form) });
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
