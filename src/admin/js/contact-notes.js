import { confirmAdminAction } from './admin-confirmation.js';

export function initContactNotes(page) {
  const template = page.querySelector('[data-note-button]');
  const panel = page.querySelector('#contact-notes');
  const name = panel.querySelector('#contact-notes-name');
  const text = panel.querySelector('[data-note-text]');
  const edit = panel.querySelector('[data-note-edit]');
  const remove = panel.querySelector('[data-note-delete]');
  const form = panel.querySelector('[data-note-form]');
  const input = form.elements.notes;
  const error = panel.querySelector('[role="alert"]');
  const save = form.querySelector('[type="submit"]');
  const cancel = form.querySelector('[data-note-cancel]');
  const buttons = panel.querySelectorAll('button');
  let contact;
  let trigger;

  function showNotes() {
    form.hidden = true;
    remove.hidden = edit.hidden = text.hidden = false;
    error.textContent = '';
    text.textContent = contact.notes.trim();
    text.scrollTop = 0;
  }

  edit.addEventListener('click', () => {
    remove.hidden = edit.hidden = text.hidden = true;
    input.value = contact.notes;
    error.textContent = '';
    form.hidden = false;
    input.focus();
  });
  cancel.addEventListener('click', () => {
    showNotes();
    edit.focus();
  });
  panel.addEventListener('cancel', event => {
    if (save.disabled) event.preventDefault();
  });

  remove.addEventListener('click', () => saveNotes(''));
  form.addEventListener('submit', event => {
    event.preventDefault();
    saveNotes(input.value.trim());
  });

  async function saveNotes(notes) {
    if (save.disabled) return;
    if (notes === contact.notes.trim()) return cancel.click();
    if (!notes && !await confirmAdminAction(`Delete the notes for ${name.textContent}? The contact will be kept.`, {
      title: 'Delete Notes',
      confirmLabel: 'Delete Notes',
    })) return;

    buttons.forEach(button => { button.disabled = true; });
    input.readOnly = true;
    save.textContent = 'Saving…';
    error.textContent = '';
    try {
      const response = await fetch('/.netlify/functions/contacts', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: contact.id, record: { notes } }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || typeof data?.record?.notes !== 'string') {
        throw new Error(data.error || 'Unable to save notes. Please try again.');
      }
      contact.notes = data.record.notes;
      if (contact.notes) {
        showNotes();
      } else {
        panel.close();
        trigger.closest('tr').focus();
        trigger.remove();
      }
    } catch (err) {
      error.textContent = err.message;
    } finally {
      buttons.forEach(button => { button.disabled = false; });
      input.readOnly = false;
      save.textContent = 'Save';
      if (panel.open && form.hidden) edit.focus();
    }
  }

  return function addNoteButton(cell, person, personName) {
    if (!person.notes?.trim()) return;

    const label = personName || person.organization || person.email || 'Contact';
    const button = template.content.firstElementChild.cloneNode(true);
    button.setAttribute('aria-label', 'View Notes for ' + label);
    button.addEventListener('click', () => {
      contact = person;
      trigger = button;
      name.textContent = label;
      showNotes();
      panel.showModal();
    });
    cell.prepend(button);
  };
}
