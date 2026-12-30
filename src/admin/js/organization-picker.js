import { createSearchPicker } from './contact-picker.js';
import { initOrganizationEditor } from './organization-editor.js';

export function initOrganizationPicker(page) {
  const container = page.querySelector('[data-organization-picker]');
  const input = container.querySelector('[data-recipient-search]');
  let organizations = [];
  let previous;
  const picker = createSearchPicker(container, {
    labelFor: org => org.name,
    placeholder: 'Search organizations',
    invalidMessage: 'Choose an organization or add a new one.',
    create: {
      sticky: true,
      label: name => name ? `+ Create Organization “${name}”` : '+ Create Organization',
      open: name => openEditor({ name }),
    },
  });

  function select(org) {
    if (!org || !picker.setSelected(org)) picker.clear();
    previous = picker.value();
  }

  const openEditor = initOrganizationEditor(page.querySelector('[data-organization-editor]'), org => {
    organizations.push(org);
    organizations.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    picker.setChoices(organizations);
    select(org);
    input.focus();
  }, () => {
    select(previous);
    input.focus();
  });

  input.addEventListener('click', () => {
    if (picker.value()) input.select();
  });
  input.addEventListener('change', () => {
    if (picker.value() || !input.value) previous = picker.value();
  });

  return {
    value: picker.value,
    setChoices(items) {
      organizations = items;
      picker.setChoices(items);
    },
    reset(id, name) {
      picker.clear();
      select(organizations.find(org => org.id === id || org.name === name?.trim()));
    },
  };
}
