import { loadOrganizations } from './organization-fields.js';
import { createContactPicker, createSearchPicker } from './contact-picker.js';
import { initOrganizationEditor } from './organization-editor.js';

async function request(resource, options) {
  const response = await fetch('/.netlify/functions/' + resource, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Unable to load ' + resource + '.');
  return data;
}

export async function loadProjectData() {
  const [{ projects }, people, organizations] = await Promise.all([request('projects'), request('contacts'), loadOrganizations()]);
  return { projects, organizations, contacts: Array.isArray(people) ? people : people.contacts };
}

export function initContactDialog(dialog, organization, onCreated) {
  const form = dialog.querySelector('form');
  const cancel = form.querySelector('[data-cancel-contact]');
  const save = form.querySelector('[type="submit"]');
  const error = form.querySelector('[role="alert"]');

  cancel.addEventListener('click', () => dialog.close());
  dialog.addEventListener('cancel', event => {
    if (save.disabled) event.preventDefault();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (save.disabled) return;
    const record = Object.fromEntries(new FormData(form));
    error.textContent = '';
    save.disabled = cancel.disabled = true;
    save.textContent = 'Creating…';
    try {
      const data = await request('contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ record }),
      });
      dialog.close();
      onCreated(data.record);
    } catch (cause) {
      error.textContent = cause.message;
    } finally {
      save.disabled = cancel.disabled = false;
      save.textContent = 'Create Contact';
    }
  });

  return {
    sticky: true,
    label: () => '+ Create Contact',
    open(query) {
      form.reset();
      error.textContent = '';
      if (organization.value) form.elements.organization.value = organization.value;
      if (query.includes('@')) {
        form.elements.email.value = query;
      } else {
        const [first, ...rest] = query.split(/\s+/);
        form.elements.firstName.value = first;
        form.elements.lastName.value = rest.join(' ');
      }
      dialog.showModal();
    },
  };
}

export function initProjectForm(form, contacts, organizations, onSaved, contactDialog) {
  const cancel = form.querySelector('[data-cancel-project]');
  const save = form.querySelector('[data-save-project]');
  const error = form.querySelector('[role="alert"]');
  const organization = form.elements.organizationId;
  const organizationSearch = form.elements.organization;
  const organizationPicker = createSearchPicker(form.querySelector('[data-organization-picker]'), {
    labelFor: org => org.name,
    placeholder: 'Search organizations',
    invalidMessage: 'Choose an organization or add a new one.',
    create: { sticky: true, label: name => name ? '+ Create Organization “' + name + '”' : '+ Create Organization', open: name => editOrganization({ name }) },
  });
  const editOrganization = initOrganizationEditor(form.closest('section').querySelector('[data-organization-editor]'), org => {
    organizations.push(org);
    organizationPicker.setChoices(organizations);
    organizationPicker.setSelected(org);
    organization.value = org.id;
    chooseClient();
  }, () => organizationSearch.focus());
  organizationPicker.setChoices(organizations);
  const search = form.elements.contact;
  const contactField = form.querySelector('[data-project-contact-field]');
  const create = contactDialog && initContactDialog(contactDialog, organizationSearch, contact => {
    contacts.push(contact);
    if (contact.organizationId && !organizations.some(org => org.id === contact.organizationId)) {
      const org = { id: contact.organizationId, name: contact.organization };
      organizations.push(org);
      organizationPicker.setChoices(organizations);
    }
    organization.value = contact.organizationId || '';
    if (contact.organizationId) organizationPicker.setSelected(organizations.find(org => org.id === contact.organizationId));
    chooseClient(contact.id);
    error.textContent = '';
    search.focus();
  });
  const picker = createContactPicker(form.querySelector('[data-recipient-picker]'), create);
  let editing = null;

  function chooseClient(contactId) {
    picker.clear();
    const matches = contacts.filter(person => person.organizationId === organization.value || person.id === contactId);
    picker.setChoices(matches);
    contactField.hidden = matches.length < 2;
    search.required = false;
    if (contactId && !picker.setSelected({ id: contactId })) error.textContent = 'Choose a contact for this project.';
    else if (!contactId && matches.length === 1) picker.setSelected({ id: matches[0].id });
    save.disabled = !organization.value;
  }
  organizationSearch.addEventListener('change', () => {
    organization.value = organizationPicker.value()?.id || '';
    chooseClient();
  });
  organization.addEventListener('change', () => organizationPicker.setSelected({ id: organization.value }));

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const contact = picker.value();
    if (save.disabled || !organization.value) return;
    error.textContent = '';
    save.disabled = cancel.disabled = true;
    save.textContent = 'Saving…';
    try {
      const budget = form.elements.namedItem('budgetedHours');
      const { project } = await request('projects', {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editing?.id,
          name: form.elements.namedItem('name').value.trim(),
          contactId: contact?.id ?? null,
          organizationId: organization.value || null,
          budgetedHours: budget.value === '' ? null : budget.valueAsNumber,
        }),
      });
      onSaved(project, contact, editing);
    } catch (cause) {
      error.textContent = cause.message;
    } finally {
      save.disabled = cancel.disabled = false;
      save.textContent = 'Save Project';
    }
  });

  return function resetProject(project = null) {
    editing = project;
    form.reset();
    error.textContent = '';
    organization.value = editing?.organizationId || '';
    if (editing?.organizationId) organizationPicker.setSelected(organizations.find(org => org.id === editing.organizationId));
    else organizationPicker.clear();
    chooseClient(editing?.contactId);
    if (save.disabled && !organizations.length) error.textContent = 'Add a contact or organization before creating a project.';
    if (editing) {
      form.elements.namedItem('name').value = editing.name;
      form.elements.namedItem('budgetedHours').value = editing.budgetedHours ?? '';
    }
  };
}
