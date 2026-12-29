import { getUser } from './neon-signup.bundle.js';
import { requestEmailAdmin } from './admin-email-api.js';
import { renderEmailStats, showStatsLoaders } from './email-stats.js';

const widget = document.querySelector('[data-latest-email]');
const find = name => widget.querySelector(`[data-${name}]`);
const status = find('stats-status');
const metrics = find('metrics');

async function loadLatestEmail() {
  const user = await getUser().catch(() => null);
  if (!user?.roles?.includes('admin')) {
    window.location.replace('/');
    return;
  }

  showStatsLoaders(metrics);
  metrics.hidden = false;
  const { email, stats } = await requestEmailAdmin(null, { latestStats: true });
  if (!email) {
    metrics.hidden = true;
    status.textContent = 'No emails have been sent yet.';
    return;
  }

  find('email-name').textContent = email.name;
  const sent = new Date(email.sentAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  find('email-date').textContent = `Sent ${sent}`;
  status.textContent = renderEmailStats(metrics, stats);
  find('email-details').hidden = false;
}

loadLatestEmail().catch(() => {
  metrics.hidden = true;
  status.className = 'mt-4 text-sm text-admin-alert';
  status.textContent = 'Unable to load email stats. Please try again later.';
});
