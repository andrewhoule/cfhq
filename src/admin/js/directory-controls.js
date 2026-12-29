export function addRowActions(row, label) {
  const cell = row.insertCell();
  cell.className = 'admin-table__actions';
  const actions = document.querySelector('[data-row-actions]').content.firstElementChild.cloneNode(true);
  const edit = actions.querySelector('[data-edit]');
  const remove = actions.querySelector('[data-delete]');
  edit.setAttribute('aria-label', 'Edit ' + label);
  remove.setAttribute('aria-label', 'Delete ' + label);
  cell.append(actions);
  return { edit, remove };
}
