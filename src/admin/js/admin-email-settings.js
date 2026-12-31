import { requestEmailAdmin } from './admin-email-api.js';

const form = document.querySelector('[data-email-settings]');
const submit = form.querySelector('button[type="submit"]');
const status = document.querySelector('[data-settings-status]');
const loader = document.querySelector('#emails-panel [data-list-loader]');

function showStatus(message, isError = false) {
  status.textContent = message;
  status.dataset.error = String(isError);
}

function fillForm(settings) {
  for (const [name, value] of Object.entries(settings)) {
    form.elements[name].value = value;
  }
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  submit.disabled = true;
  const settings = Object.fromEntries(new FormData(form));
  showStatus('Saving settings…');
  try {
    const result = await requestEmailAdmin({ action: 'settings', settings });
    fillForm(result.settings);
    showStatus('Email settings saved.');
  } catch (error) {
    showStatus(error.message, true);
  } finally {
    submit.disabled = false;
  }
});

try {
  const { settings } = await requestEmailAdmin(undefined, { settingsOnly: true });
  fillForm(settings);
  form.hidden = false;
  showStatus('');
} catch (error) {
  showStatus(error.message, true);
} finally {
  loader.hidden = true;
}
