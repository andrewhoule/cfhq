const searchable = (text) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function contactOptionLabel(person) {
  const name = `${person.firstName || ''} ${person.lastName || ''}`.trim();
  return name || person.organization || person.email || 'Unnamed contact';
}

export function contactLabel(person) {
  const identity = contactOptionLabel(person);
  return person.organization && person.organization !== identity
    ? `${identity} (${person.organization})` : identity;
}

export function createContactPicker(picker, create) {
  return createSearchPicker(picker, {
    create,
    labelFor: contactOptionLabel,
    extraSearch: person => [person.organization, person.email].join(' '),
    placeholder: 'Search by name, organization, or email',
    emptyPlaceholder: 'No contacts available',
    invalidMessage: 'Choose a contact from the list.',
  });
}

export function createSearchPicker(picker, { labelFor, renderOption, extraSearch, placeholder, emptyPlaceholder, invalidMessage, create }) {
  const input = picker.querySelector('[data-recipient-search]');
  const toggle = picker.querySelector('[data-recipient-toggle]');
  const menu = picker.querySelector('[data-recipient-menu]');
  const list = picker.querySelector('[data-recipient-options]');
  const empty = picker.querySelector('[data-recipient-no-results]');
  if (create?.sticky) list.classList.add('scroll-pb-12');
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
    if (create) {
      const name = query.trim();
      matches.push({ label: create.label(name), createName: name });
    }
    const options = matches.map(({ item, label, createName }, index) => {
      const option = document.createElement('li');
      option.id = `${list.id}-${index}`;
      option.dataset.optionIndex = index;
      option.setAttribute('role', 'option');
      option.setAttribute('aria-selected', 'false');
      if (createName !== undefined) {
        option.className = 'font-semibold text-admin-turquoise';
        if (create.sticky) option.classList.add('sticky', 'bottom-0', 'bg-admin-navy', 'border-t', 'border-white/20', 'wrap-anywhere');
      }
      if (item && renderOption) renderOption(option, label, item);
      else option.textContent = label;
      return option;
    });
    list.replaceChildren(...options);
    menu.hidden = false;
    list.scrollTop = 0;
    if (empty) empty.hidden = matches.length > 0;
    activeIndex = -1;
    input.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-expanded', 'true');
    input.removeAttribute('aria-activedescendant');
  }

  function choose(index) {
    const choice = matches[index];
    if (!choice) return;
    if (choice.createName !== undefined) {
      close();
      create.open(choice.createName);
      return;
    }
    selected = choice.item;
    input.value = choice.label;
    input.setCustomValidity('');
    input.focus();
    close();
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  input.addEventListener('input', () => {
    selected = undefined;
    input.setCustomValidity(input.value ? invalidMessage : '');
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
    clear() {
      selected = undefined;
      input.value = '';
      input.setCustomValidity('');
      close();
    },
    setSelected(item) {
      const choice = choices.find(({ item: candidate }) => candidate.id === item?.id);
      if (!choice) return false;
      selected = choice.item;
      input.value = choice.label;
      input.setCustomValidity('');
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    },
    setChoices(items) {
      choices = items.map((item) => {
        const label = labelFor(item);
        return { item, label, search: searchable([label, extraSearch?.(item)].join(" ")) };
      });
      input.disabled = toggle.disabled = !create && choices.length === 0;
      input.placeholder = input.disabled ? emptyPlaceholder : placeholder;
    },
  };
}
