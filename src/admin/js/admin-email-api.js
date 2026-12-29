export async function requestEmailAdmin(body, { settingsOnly = false, latestStats = false, statsId, signal } = {}) {
  const url = new URL('/.netlify/functions/admin-emails', window.location.origin);
  if (settingsOnly) url.searchParams.set('view', 'settings');
  else if (latestStats) url.searchParams.set('view', 'latest-stats');
  else if (statsId) {
    url.searchParams.set('view', 'stats');
    url.searchParams.set('id', statsId);
  }
  const response = await fetch(url, body ? {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  } : { signal });
  if (response.status === 401 || response.status === 403) {
    if (response.status === 401 && !body) window.location.replace('/');
    if (response.status === 401) throw new Error('Your admin session could not be verified.');
  }
  const responseText = await response.text();
  let result = null;
  try {
    result = JSON.parse(responseText);
  } catch {}
  if (!response.ok) {
    throw new Error(result?.error || responseText || 'Unable to complete the request.');
  }
  if (!result) {
    throw new Error('Unable to complete the request.');
  }
  return result;
}
