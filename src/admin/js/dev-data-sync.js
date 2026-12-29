import { createAdminFlash } from './admin-flash.js';
import { confirmAdminAction } from './admin-confirmation.js';

export function attachDevelopmentSync() {
  const button = document.querySelector('[data-dev-sync]');
  if (!button || !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) return;
  const label = button.querySelector('[data-sync-label]');
  const flash = createAdminFlash(document.querySelector('[data-dev-sync-feedback]'));
  const successKey = 'admin-development-sync-complete';
  button.hidden = false;
  if (sessionStorage.getItem(successKey)) {
    sessionStorage.removeItem(successKey);
    flash.show('Sync complete');
  }

  button.addEventListener('click', async () => {
    const confirmed = await confirmAdminAction(
      'Replace all local contacts, organizations (when available on production), email campaigns, sender settings, agreements (including imported agreements and their signed PDFs), agreement templates, projects, and time entries (including running timers) with production data? This page will reload and unsaved changes will be lost.',
      { title: 'Sync From Production', confirmLabel: 'Sync' },
    );
    if (!confirmed) return;

    button.disabled = true;
    label.textContent = 'Syncing…';
    flash.hide();
    try {
      const response = await fetch('/.netlify/functions/dev-data-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope: 'all' }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.counts) throw new Error(result?.error || 'Unable to sync from production.');
      sessionStorage.setItem(successKey, 'true');
      location.reload();
    } catch (error) {
      flash.show(error.message || 'Unable to sync from production.', true, { persistent: true });
      label.textContent = 'Sync From Production';
      button.disabled = false;
    }
  });
}
