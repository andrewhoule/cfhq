const searchable = (text) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function createContactPicker(picker, labelFor) {
  const input = picker.querySelector('[data-recipient-search]');
  const toggle = picker.querySelector('[data-recipient-toggle]');
  const menu = picker.querySelector('[data-recipient-menu]');
  const list = picker.querySelector('[data-recipient-options]');
  const empty = picker.querySelector('[data-recipient-no-results]');
  let choices = [];
  let matches = [];
  let selected;
  let activeIndex = -1;

  function close() {
    menu.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
  }

  function open(query = '') {
    const words = searchable(query).trim().split(/\s+/);
    matches = choices.filter(({ search }) => words.every((word) => search.includes(word)));
    const options = matches.map(({ label }, index) => {
      const option = document.createElement('li');
      option.id = `${list.id}-${index}`;
      option.dataset.optionIndex = index;
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', 'false');
      option.textContent = label;
      return option;
    });
    list.replaceChildren(...options);
    menu.hidden = false;
    list.scrollTop = 0;
    empty.hidden = matches.length > 0;
    activeIndex = -1;
    input.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-expanded', 'true');
    input.removeAttribute('aria-activedescendant');
  }

  function choose(index) {
    const choice = matches[index];
    if (!choice) return;
    selected = choice.person;
    input.value = choice.label;
    input.setCustomValidity('');
    input.focus();
    close();
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  input.addEventListener('input', () => {
    selected = undefined;
    input.setCustomValidity(input.value ? 'Choose a contact from the list.' : '');
    open(input.value);
  });
  input.addEventListener('click', () => {
    if (menu.hidden) open(selected ? '' : input.value);
  });
  toggle.addEventListener('click', () => {
    if (!menu.hidden) {
      close();
      return;
    }
    input.focus();
    open();
  });
  list.addEventListener('mousedown', (event) => event.preventDefault());
  list.addEventListener('click', (event) => {
    const option = event.target.closest('[data-option-index]');
    if (option) choose(Number(option.dataset.optionIndex));
  });
  picker.addEventListener('focusout', (event) => {
    if (!picker.contains(event.relatedTarget)) close();
  });
  picker.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.isComposing && !menu.hidden) {
      event.preventDefault();
      close();
    }
  });
  input.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Enter' && !menu.hidden) {
      event.preventDefault();
      choose(Math.max(activeIndex, 0));
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    if (menu.hidden) open(selected ? '' : input.value);
    if (!matches.length) return;
    list.children[activeIndex]?.setAttribute('aria-selected', 'false');
    activeIndex = event.key === 'ArrowDown'
      ? (activeIndex + 1) % matches.length
      : (activeIndex > 0 ? activeIndex - 1 : matches.length - 1);
    const option = list.children[activeIndex];
    option.setAttribute('aria-selected', 'true');
    input.setAttribute('aria-activedescendant', option.id);
    option.scrollIntoView({ block: 'nearest' });
  });

  return {
    value: () => selected,
    setSelected(person) {
      const choice = choices.find(({ person: candidate }) => candidate.id === person?.id);
      if (!choice) return false;
      selected = choice.person;
      input.value = choice.label;
      input.setCustomValidity('');
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    },
    setChoices(people) {
      choices = people.map((person) => {
        const label = labelFor(person);
        return { person, label, search: searchable(label) };
      });
      input.disabled = toggle.disabled = choices.length === 0;
    input.placeholder = choices.length ? 'Search by name, organization, or email' : 'No contacts available';
    },
  };
}
