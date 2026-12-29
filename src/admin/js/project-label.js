export function renderProjectLabel(element, name, color) {
  element.textContent = name;
  if (!color) return;
  const dot = document.createElement('span');
  dot.className = 'mr-2 inline-block size-3 rounded-full ring-1 ring-inset ring-black/15';
  dot.style.backgroundColor = color;
  dot.setAttribute('aria-hidden', 'true');
  const title = document.createElement('span');
  title.className = 'font-semibold text-admin-navy';
  title.textContent = name;
  element.replaceChildren(dot, title);
}

function websiteUrl(website) {
  const value = website?.trim();
  if (!value) return null;
  try {
    const url = new URL(/^[a-z][\w+.-]*:/i.test(value) ? value : 'https://' + value);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

export function renderOrganization(cell, name, website) {
  const url = websiteUrl(website);
  if (!name || !url) {
    cell.textContent = name || '—';
    return;
  }
  const site = document.createElement('a');
  site.href = url;
  site.target = '_blank';
  site.rel = 'noopener noreferrer';
  site.className = 'text-admin-turquoise underline hover:text-admin-tangerine';
  site.textContent = name;
  cell.append(site);
}
