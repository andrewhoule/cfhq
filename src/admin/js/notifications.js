const endpoint = '/.netlify/functions/notifications';
const zone = 'America/New_York';
const day = new Intl.DateTimeFormat('en-US', { timeZone: zone, dateStyle: 'medium' });
const clock = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeStyle: 'short' });
const display = {
  timer: ['Timer Still Running', 'View Timer', 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2'],
  viewed: ['Agreement Viewed', 'View Agreement', 'M2 12Q12-3 22 12Q12 27 2 12M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0'],
  signed: ['Agreement Signed', 'Review & Sign', 'M4 16 17 3l4 4-13 13H4zM14 6l4 4M13 21h8'],
  completed: ['Agreement Completed', 'View Agreement', 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 12l3 3 7-7'],
};

function notificationFavicon() {
  const originals = [...document.querySelectorAll('link[rel~="icon"]')];
  const original = originals.find(link => link.type === 'image/svg+xml');
  const icon = document.createElement('link');
  icon.rel = 'icon';
  icon.type = 'image/png';
  icon.sizes = '64x64';
  const image = new Image();
  const tangerine = getComputedStyle(document.documentElement).getPropertyValue('--color--tangerine').trim() || '#e69135';
  let color;

  function draw() {
    if (!color) return;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(image, 0, 0, 64, 64);
    ctx.beginPath();
    ctx.arc(53, 11, 10, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    icon.href = canvas.toDataURL();
    // Chrome can prefer the original SVG or ICO over an additional PNG.
    if (!icon.isConnected) {
      for (const link of originals) link.remove();
      document.head.append(icon);
    }
  }

  image.onload = draw;
  image.onerror = () => { color = null; };
  return ({ timerRunning, unread }) => {
    const next = timerRunning ? '#22c55e' : unread ? tangerine : null;
    if (!original || next === color) return;
    color = next;
    if (!color) {
      if (icon.isConnected) icon.replaceWith(...originals);
    } else if (image.complete && image.naturalWidth) {
      draw();
    } else {
      image.src = original.href;
    }
  };
}

export function attachNotifications() {
  const setFavicon = notificationFavicon();
  const panel = document.querySelector('#notifications');
  const button = document.querySelector('[data-notification-button]');
  const badges = document.querySelectorAll('[data-notification-count]');
  const find = key => panel.querySelector('[data-' + key + ']');
  const list = find('items');
  const error = find('error');
  const filters = panel.querySelectorAll('[data-filter]');
  let filter = 'unread';
  let offset = 0;
  let revision = 0;
  let previous;

  function render(items) {
    const today = day.format(Date.now());
    const content = document.createDocumentFragment();
    let group;
    for (const item of items) {
      const date = new Date(item.createdAt);
      const label = day.format(date);
      if (label !== group) {
        group = label;
        const heading = document.createElement('h3');
        heading.className = 'mt-5 font-admin-body text-sky-200 text-[0.78rem] font-bold tracking-[0.05em] uppercase';
        heading.textContent = label === today ? 'Today' : label;
        content.append(heading);
      }
      const row = panel.querySelector('template').content.firstElementChild.cloneNode(true);
      const [title, action, icon] = display[item.kind];
      row.dataset.id = item.id;
      row.querySelector('path').setAttribute('d', icon);
      const heading = row.querySelector('[data-heading]');
      heading.textContent = title;
      heading.classList.toggle('font-bold', item.unread);
      row.querySelector('[data-dot]').hidden = !item.unread;
      const markRead = row.querySelector('[data-read]');
      markRead.hidden = !item.unread;
      markRead.setAttribute('aria-label', 'Mark as Read – ' + title + ' – ' + item.subject);
      row.querySelector('[data-dismiss]').setAttribute('aria-label', 'Dismiss ' + title + ' – ' + item.subject);
      row.querySelector('[data-message]').textContent = item.kind === 'timer'
        ? item.subject + ' has been running for at least four hours.'
        : item.subject + ' · ' + item.clientName;
      row.querySelector('[data-action]').textContent = action;
      row.querySelector('a').href = item.kind === 'timer' ? '/time/' : '/maintenance-agreements/detail/?id=' + item.agreementId;
      const time = row.querySelector('time');
      time.dateTime = item.createdAt;
      time.textContent = clock.format(date);
      content.append(row);
    }
    if (!items.length) {
      const empty = document.createElement('p');
      empty.className = 'mt-6 text-center text-sm text-slate-300';
      empty.textContent = filter === 'all' ? 'No notifications yet.' : 'No unread notifications.';
      content.append(empty);
    }
    list.replaceChildren(content);
  }

  async function refresh() {
    const version = ++revision;
    const query = panel.open && !document.hidden ? '?list=' + filter + '&offset=' + offset : '';
    try {
      const response = await fetch(endpoint + query, { cache: 'no-store' });
      if (!response.ok) throw new Error();
      const data = await response.json();
      if (version !== revision) return;
      setFavicon(data);
      for (const badge of badges) {
        const number = badge.firstElementChild || badge;
        number.textContent = data.unread;
        badge.hidden = !data.unread;
      }
      button.setAttribute('aria-label', 'Notifications, ' + data.unread + ' Unread');
      error.textContent = '';
      if (!data.items) return;
      find('read-all').disabled = !data.unread;
      if (!data.items.length && offset) return select(filter);
      find('newer').hidden = !offset;
      find('older').hidden = !data.more;
      const key = JSON.stringify([day.format(Date.now()), filter, data.items]);
      if (key !== previous) render(data.items);
      previous = key;
    } catch {
      if (version === revision) error.textContent = 'Unable to load notifications. Reopen the panel to retry.';
    } finally {
      if (version === revision) find('loading').hidden = true;
    }
  }

  async function update(action, id, navigate) {
    try {
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, id }), keepalive: true,
      });
      if (!response.ok) throw new Error();
      if (!navigate) await refresh();
    } catch {
      error.textContent = 'Unable to save this change. Please try again.';
    }
  }

  function select(value, start = 0) {
    filter = value;
    offset = start;
    filters.forEach(tab => tab.setAttribute('aria-pressed', String(tab.dataset.filter === filter)));
    previous = null;
    list.replaceChildren();
    find('newer').hidden = find('older').hidden = true;
    list.parentElement.scrollTop = 0;
    find('loading').hidden = false;
    refresh();
  }
  button.addEventListener('click', () => {
    panel.showModal();
    select('unread');
  });
  filters.forEach(tab => tab.addEventListener('click', () => select(tab.dataset.filter)));
  find('older').addEventListener('click', () => select(filter, offset + 30));
  find('newer').addEventListener('click', () => select(filter, Math.max(0, offset - 30)));
  find('read-all').addEventListener('click', () => update('read-all'));
  list.addEventListener('click', event => {
    const row = event.target.closest('[data-id]');
    if (!row) return;
    const link = event.target.closest('a');
    if (event.target.closest('[data-dismiss]')) update('dismiss', row.dataset.id);
    else if (link || event.target.closest('[data-read]')) update('read', row.dataset.id, link);
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  document.addEventListener('notifications-changed', refresh);
  window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
  setInterval(refresh, 45000);
  refresh();
}
