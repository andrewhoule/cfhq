const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });

export function showStatsLoaders(panel) {
  panel.querySelector('[data-stats-sent-label]').textContent = 'Sent';
  const loader = panel.querySelector('[data-stats-loader]').content;
  for (const metric of panel.querySelectorAll('dl dd')) metric.replaceChildren(loader.cloneNode(true));
}

export function renderEmailStats(panel, stats) {
  const find = name => panel.querySelector(`[data-${name}]`);
  const count = stats.sent ?? stats.accepted;
  find('stats-sent-label').textContent = stats.sent == null && count != null ? `Accepted by ${stats.provider || 'Mailjet'}` : 'Sent';
  find('stats-sent').textContent = count?.toLocaleString() ?? '—';
  find('stats-opens').textContent = stats.openRate == null ? '—' : percent.format(stats.openRate);
  find('stats-clicks').textContent = stats.clickRate == null ? '—' : percent.format(stats.clickRate);
  find('stats-unsubscribed').textContent = stats.unsubscribed?.toLocaleString() ?? '—';
  const source = stats.productionMatch ? 'Production stats from Mailjet. ' : '';
  return stats.provider === 'MailHog' ? 'Tracking statistics are unavailable for local email.'
    : stats.sent == null ? 'Mailjet tracking data is currently unavailable.'
    : stats.sent === 0 ? 'Mailjet has recorded no sent messages yet.'
      : source + 'Rates use unique tracked opens and clicks as a percentage of sent emails.';
}
