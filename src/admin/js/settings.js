import { createAdminFlash } from './admin-flash.js';

const tabs = [...document.querySelectorAll('[role="tablist"][aria-label="Settings"] [role="tab"]')];

function selectTab(selected) {
  for (const tab of tabs) {
    const active = tab === selected;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
    document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
  }
  if (!panel.hidden) loadPreferences();
}

tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectTab(tab));
  tab.addEventListener('keydown', event => {
    const target = {
      ArrowLeft: (index + tabs.length - 1) % tabs.length,
      ArrowRight: (index + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (target === undefined) return;
    event.preventDefault();
    tabs[target].focus();
    selectTab(tabs[target]);
  });
});

const panel = document.querySelector('#notifications-panel');
const form = panel.querySelector('form');
const rows = [...form.querySelectorAll('[data-kind]')];
const loader = panel.querySelector('[data-list-loader]');
const status = panel.querySelector('[data-notification-status]');
const endpoint = '/.netlify/functions/notifications?view=preferences';
const flash = createAdminFlash(document);

async function requestPreferences(preferences) {
  const response = await fetch(endpoint, preferences ? {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ preferences }),
  } : {});
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || 'Unable to access notification settings.');
  return result;
}

async function loadPreferences() {
  if (!form.hidden || panel.dataset.loading) return;
  panel.dataset.loading = 'true';
  loader.hidden = false;
  status.textContent = '';
  try {
    const { preferences } = await requestPreferences();
    for (const row of rows) {
      const setting = preferences.find(item => item.kind === row.dataset.kind);
      for (const input of row.querySelectorAll('input')) input.checked = setting[input.name];
    }
    form.hidden = false;
  } catch (error) {
    status.dataset.error = 'true';
    status.textContent = error.message;
  } finally {
    loader.hidden = true;
    delete panel.dataset.loading;
  }
}

form.addEventListener('change', () => { status.textContent = ''; });
form.addEventListener('submit', async event => {
  event.preventDefault();
  const preferences = rows.map(row => ({
    kind: row.dataset.kind,
    app: row.querySelector('[name="app"]').checked,
    email: row.querySelector('[name="email"]').checked,
  }));
  const controls = form.querySelectorAll('input, button');
  controls.forEach(control => { control.disabled = true; });
  status.dataset.error = 'false';
  status.textContent = 'Saving settings…';
  try {
    await requestPreferences(preferences);
    status.textContent = '';
    flash.show('Notification settings saved.');
  } catch (error) {
    status.dataset.error = 'true';
    status.textContent = error.message;
  } finally {
    controls.forEach(control => { control.disabled = false; });
  }
});
