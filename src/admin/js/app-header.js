export function attachAppHeader() {
  const account = document.querySelector('[data-app-header]');
  const trigger = account.querySelector('[aria-controls="app-profile"]');
  const panel = account.querySelector('#app-profile');

  function setOpen(open) {
    panel.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
  }

  trigger.addEventListener('click', () => setOpen(panel.hidden));
  panel.addEventListener('click', () => setOpen(false));
  account.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !panel.hidden) {
      setOpen(false);
      trigger.focus();
    }
  });
  function closeOutside(event) {
    if (!panel.hidden && !trigger.contains(event.target) && !panel.contains(event.target)) setOpen(false);
  }
  document.addEventListener('click', closeOutside);
  document.addEventListener('focusin', closeOutside);
  account.hidden = false;
}
