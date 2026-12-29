import { addOrganizationOptions, loadOrganizations, suggestOrganizations } from './organization-fields.js';
import { createContactPicker } from './contact-picker.js';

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

function initProjectColor(form) {
  const toggle = form.querySelector('#project-color-toggle');
  const palette = form.querySelector('#project-palette');
  const color = form.elements.namedItem('color');
  const presets = palette.querySelectorAll('[data-color]');

  function expand(open) {
    palette.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }

  function refresh() {
    toggle.style.backgroundColor = color.value;
    toggle.title = color.value;
    for (const preset of presets) {
      preset.setAttribute('aria-pressed', String(preset.dataset.color === color.value));
    }
  }

  function close() {
    expand(false);
    toggle.focus();
  }

  for (const preset of presets) {
    preset.style.backgroundColor = preset.dataset.color;
    preset.addEventListener('click', () => {
      color.value = preset.dataset.color;
      refresh();
      close();
    });
  }
  toggle.addEventListener('click', () => expand(palette.hidden));
  color.addEventListener('input', refresh);
  color.addEventListener('change', () => {
    refresh();
    close();
  });
  form.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !palette.hidden) {
      event.preventDefault();
      close();
    }
  });

  return () => {
    expand(false);
    refresh();
  };
}

function initContactDialog(dialog, organization, onCreated) {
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
      if (organization.value) form.elements.organization.value = organization.selectedOptions[0].textContent;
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
  const resetColor = initProjectColor(form);
  const cancel = form.querySelector('[data-cancel-project]');
  const save = form.querySelector('[data-save-project]');
  const error = form.querySelector('[role="alert"]');
  const organization = form.elements.organizationId;
  const search = form.elements.contact;
  addOrganizationOptions(organization, organizations);
  const quickOrg = contactDialog?.querySelector('[name="organization"]');
  if (quickOrg) suggestOrganizations(quickOrg, organizations);
  const create = contactDialog && initContactDialog(contactDialog, organization, contact => {
    contacts.push(contact);
    if (contact.organizationId && !organizations.some(org => org.id === contact.organizationId)) {
      const org = { id: contact.organizationId, name: contact.organization };
      organizations.push(org);
      addOrganizationOptions(organization, [org]);
      suggestOrganizations(quickOrg, organizations);
    }
    organization.value = contact.organizationId || '';
    chooseClient(contact.id);
    error.textContent = '';
    search.focus();
  });
  const picker = createContactPicker(form.querySelector('[data-recipient-picker]'), create);
  let editing = null;

  function chooseClient(contactId) {
    picker.clear();
    const matches = contacts.filter(person => !organization.value ||
      person.organizationId === organization.value || person.id === contactId);
    picker.setChoices(matches);
    search.required = !organization.value;
    form.querySelector('[data-required-marker]').hidden = !search.required;
    if (contactId && !picker.setSelected({ id: contactId })) error.textContent = 'Choose a contact for this project.';
    save.disabled = !organization.value && !create && !contacts.length;
  }
  organization.addEventListener('change', () => chooseClient());
  search.addEventListener('change', () => {
    const person = picker.value();
    if (person?.organizationId && !organization.value && organizations.some(org => org.id === person.organizationId)) {
      organization.value = person.organizationId;
      chooseClient(person.id);
    }
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    const contact = picker.value();
    if (save.disabled || (!contact && !organization.value)) return;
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
          color: form.elements.namedItem('color').value,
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
    chooseClient(editing?.contactId);
    if (save.disabled && !organizations.length) error.textContent = 'Add a contact or organization before creating a project.';
    if (editing) {
      form.elements.namedItem('name').value = editing.name;
      form.elements.namedItem('color').value = editing.color;
      form.elements.namedItem('budgetedHours').value = editing.budgetedHours ?? '';
    }
    resetColor();
  };
}
