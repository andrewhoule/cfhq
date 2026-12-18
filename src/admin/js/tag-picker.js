export function createTagPicker(picker, { allowCreate = false, onChange = () => {} } = {}) {
  const tagOptions = picker.querySelector('[data-tag-options]');
  const tagSearch = picker.querySelector('[data-tag-search]');
  const tagToggle = picker.querySelector('[data-tag-toggle]');
  const placeholder = tagSearch.placeholder;
  const selectedTags = new Set();
  let availableTags = [];
  let activeTagIndex = -1;

  const closeTagOptions = () => {
    tagOptions.hidden = true;
    tagSearch.setAttribute('aria-expanded', 'false');
    tagSearch.removeAttribute('aria-activedescendant');
    activeTagIndex = -1;
  };

  const renderTagOptions = () => {
    const query = tagSearch.value.trim();
    const search = query.toLowerCase();
    const matches = availableTags.filter((tag) => !selectedTags.has(tag) && tag.toLowerCase().includes(search));
    const canCreate = allowCreate && query && !availableTags.some((tag) => tag.toLowerCase() === search);
    if (canCreate) matches.push(query);

    tagOptions.replaceChildren();
    matches.forEach((tag, index) => {
      const option = document.createElement('li');
      option.id = `${tagOptions.id}-${index}`;
      option.setAttribute('role', 'option');
      option.dataset.tag = tag;
      option.textContent = canCreate && index === matches.length - 1 ? `Create “${tag}”` : tag;
      tagOptions.append(option);
    });
    if (!matches.length) {
      const empty = document.createElement('li');
      empty.setAttribute('role', 'option');
      empty.setAttribute('aria-disabled', 'true');
      empty.textContent = 'No available tags';
      tagOptions.append(empty);
    }
    tagOptions.hidden = false;
    tagOptions.scrollTop = 0;
    tagSearch.setAttribute('aria-expanded', 'true');
    tagSearch.removeAttribute('aria-activedescendant');
    activeTagIndex = -1;
  };

  const renderSelectedTags = () => {
    picker.querySelectorAll('[data-tag-chip]').forEach((chip) => chip.remove());
    selectedTags.forEach((tag) => {
      const chip = document.createElement('span');
      chip.className = 'tag-picker__chip';
      chip.dataset.tagChip = '';
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.setAttribute('aria-label', `Remove ${tag}`);
      remove.textContent = '×';
      remove.addEventListener('click', () => {
        selectedTags.delete(tag);
        renderSelectedTags();
        tagSearch.focus();
        renderTagOptions();
        onChange();
      });
      chip.append(tag, remove);
      tagSearch.before(chip);
    });
    tagSearch.placeholder = selectedTags.size ? 'Add another tag' : placeholder;
  };

  const reset = (choices, tags = []) => {
    selectedTags.clear();
    tags.map((tag) => String(tag || '').trim()).filter(Boolean).forEach((tag) => selectedTags.add(tag));
    availableTags = [...new Set([...choices, ...selectedTags])].sort((a, b) => a.localeCompare(b));
    tagSearch.value = '';
    renderSelectedTags();
    closeTagOptions();
  };

  const selectTag = (tag) => {
    selectedTags.add(tag);
    if (!availableTags.includes(tag)) {
      availableTags.push(tag);
      availableTags.sort((a, b) => a.localeCompare(b));
    }
    tagSearch.value = '';
    renderSelectedTags();
    renderTagOptions();
    onChange();
  };

  tagSearch.addEventListener('focus', renderTagOptions);
  tagSearch.addEventListener('click', renderTagOptions);
  tagSearch.addEventListener('input', renderTagOptions);

  tagToggle.addEventListener('mousedown', (event) => event.preventDefault());
  tagToggle.addEventListener('click', () => {
    if (tagOptions.hidden) {
      tagSearch.focus();
      renderTagOptions();
    } else {
      closeTagOptions();
    }
  });

  picker.addEventListener('focusout', (event) => {
    if (!picker.contains(event.relatedTarget)) closeTagOptions();
  });

  document.addEventListener('pointerdown', (event) => {
    if (!picker.contains(event.target)) closeTagOptions();
  });

  tagOptions.addEventListener('mousedown', (event) => {
    if (event.target.closest('[data-tag]')) event.preventDefault();
  });

  tagOptions.addEventListener('click', (event) => {
    const option = event.target.closest('[data-tag]');
    if (option) {
      tagSearch.focus();
      selectTag(option.dataset.tag);
    }
  });

  tagSearch.addEventListener('keydown', (event) => {
    if (event.isComposing) return;
    if (event.key === 'Escape' && !tagOptions.hidden) {
      if (!tagSearch.closest('dialog[open]')) event.preventDefault();
      closeTagOptions();
    }

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (tagOptions.hidden) renderTagOptions();
      const options = [...tagOptions.querySelectorAll('[data-tag]')];
      if (!options.length) return;
      options[activeTagIndex]?.removeAttribute('data-active');
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      const start = activeTagIndex < 0 && direction < 0 ? 0 : activeTagIndex;
      activeTagIndex = (start + direction + options.length) % options.length;
      const active = options[activeTagIndex];
      active.setAttribute('data-active', '');
      tagSearch.setAttribute('aria-activedescendant', active.id);
      active.scrollIntoView({ block: 'nearest' });
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      if (tagOptions.hidden) renderTagOptions();
      const active = tagOptions.querySelector('[data-active]') || tagOptions.querySelector('[data-tag]');
      if (active) selectTag(active.dataset.tag);
    }

    if (event.key === 'Backspace' && !tagSearch.value && selectedTags.size) {
      selectedTags.delete([...selectedTags].at(-1));
      renderSelectedTags();
      renderTagOptions();
      onChange();
    }
  });

  return { reset, values: () => [...selectedTags] };
}
