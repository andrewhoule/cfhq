import { confirmAdminAction } from './admin-confirmation.js';

export function attachDevelopmentSync(section, refresh) {
  const button = section.querySelector('[data-dev-sync]');
  if (!button) return;
  const status = section.querySelector('[data-dev-sync-status]');
  const toast = section.querySelector('[data-dev-sync-toast]');
  const toastMessage = section.querySelector('[data-dev-sync-toast-message]');
  const scope = button.dataset.devSync;
  const recordsByScope = {
    audience: 'audience contacts',
    emails: 'email campaigns and sender settings',
    agreements: 'maintenance agreements',
    'agreement-templates': 'agreement templates',
  };
  const records = recordsByScope[scope];
  let toastTimer;

  button.addEventListener('click', async () => {
    const confirmed = await confirmAdminAction(`Replace development ${records} with a copy from production?`, {
      title: 'Sync from production',
      confirmLabel: 'Sync',
    });
    if (!confirmed) return;
    button.disabled = true;
    clearTimeout(toastTimer);
    toast.hidden = true;
    toastMessage.textContent = '';
    status.textContent = 'Syncing from production…';
    try {
      const response = await fetch('/.netlify/functions/dev-data-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result) throw new Error(result?.error || 'Unable to sync from production.');
      status.textContent = '';
      toast.hidden = false;
      toastMessage.textContent = 'Sync complete';
      toastTimer = setTimeout(() => { toast.hidden = true; }, 5000);
      try {
        await refresh();
      } catch {
        status.textContent = 'Sync complete. Reload this page to see the updated records.';
      }
    } catch (error) {
      status.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
}
