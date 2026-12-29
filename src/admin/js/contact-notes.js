export function initContactNotes(page) {
  const template = page.querySelector('[data-note-button]');
  const panel = page.querySelector('#contact-notes');
  const name = panel.querySelector('#contact-notes-name');
  const text = panel.querySelector('[data-note-text]');

  return function addNoteButton(cell, person, personName) {
    const notes = person.notes?.trim();
    if (!notes) return;

    const label = personName || person.organization || person.email || 'Contact';
    const button = template.content.firstElementChild.cloneNode(true);
    button.setAttribute('aria-label', 'View Notes for ' + label);
    button.addEventListener('click', () => {
      name.textContent = label;
      text.textContent = notes;
      panel.showModal();
      text.scrollTop = 0;
    });
    cell.prepend(button);
  };
}
