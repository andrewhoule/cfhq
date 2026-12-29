export function renderFilterChips(activeFiltersEl, filters, applyFilters) {
  activeFiltersEl.replaceChildren();

  for (const [label, input, displayValue] of filters) {
    const value = displayValue ?? input.selectedOptions?.[0]?.textContent ?? input.value.trim();
    if (!input.value || !value) continue;
    const item = document.createElement('li');
    item.className = 'max-w-full';
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = 'inline-flex max-w-full cursor-pointer items-center gap-2 border border-admin-border bg-white px-3 py-1.5 text-left text-sm text-admin-blue hover:border-admin-blue hover:bg-admin-khaki';
    chip.setAttribute('aria-label', `Remove ${label} Filter, ${value}`);
    const text = document.createElement('span');
    text.className = 'wrap-anywhere';
    text.textContent = `${label}: ${value}`;
    const remove = document.createElement('span');
    remove.setAttribute('aria-hidden', 'true');
    remove.textContent = '×';
    chip.append(text, remove);
    chip.addEventListener('click', () => {
      input.value = '';
      applyFilters();
      input.focus();
    });
    item.append(chip);
    activeFiltersEl.append(item);
  }
}
