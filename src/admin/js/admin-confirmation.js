export function confirmAdminAction(message, { title, confirmLabel }) {
  const dialog = document.querySelector('[data-admin-confirmation]');
  if (dialog.open) return Promise.resolve(false);

  dialog.querySelector('#admin-confirmation-title').textContent = title;
  dialog.querySelector('#admin-confirmation-description').textContent = message;
  const confirmButton = dialog.querySelector('[data-confirm-button]');
  confirmButton.textContent = confirmLabel;
  confirmButton.toggleAttribute('data-delete', /^Delete\b/.test(confirmLabel));
  dialog.returnValue = '';
  dialog.showModal();

  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'confirm'), { once: true });
  });
}
