import { addRowActions } from './directory-controls.js';
import { confirmAdminAction } from './admin-confirmation.js';
import { initOrganizationEditor, requestOrganizations } from './organization-editor.js';
import { getUser } from './neon-signup.bundle.js';
import { renderOrganization, renderProjectLabel } from './project-label.js';
import { contactLabel } from './contact-picker.js';
import { duration } from './duration.js';
import { renderFilterChips } from './filter-chips.js';
import { matchesListSearch } from './admin-list-search.js';

const page = document.querySelector('[data-organizations]');
const find = key => page.querySelector(`[data-${key}]`);
const id = new URLSearchParams(location.search).get('id');
const action = new URLSearchParams(location.search).get('action');
const search = find('search');
const open = find('open');
const statusFilter = find('status-filter');

function link(parent, href, label) {
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.className = 'min-w-0 wrap-anywhere admin-inline-link';
  anchor.textContent = label;
  parent.append(anchor);
  return anchor;
}

function possibleDuplicates(organizations) {
  const keys = new Map();
  for (const org of organizations) {
    // Similar spelling is only a review hint. Keep separate records and IDs.
    const key = org.name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
    if (!keys.has(key)) keys.set(key, []);
    keys.get(key).push(org);
  }
  return new Set([...keys.values()].filter(group => group.length > 1).flat());
}

async function deleteOrganization(org, button, onDeleted) {
  const error = find('error');
  error.textContent = '';
  if (!await confirmAdminAction(`Delete ${org.name}? This cannot be undone.`, {
    title: 'Delete Organization', confirmLabel: 'Delete',
  })) return;
  button.disabled = true;
  try {
    await requestOrganizations('', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: org.id }),
    });
    onDeleted();
  } catch (cause) {
    error.textContent = cause.message;
    error.scrollIntoView({ block: 'nearest' });
    button.disabled = false;
  }
}

function directory(organizations) {
  const table = page.querySelector('table');
  const body = table.tBodies[0];
  const error = find('error');

  function refresh(saved) {
    const existing = organizations.find(org => org.id === saved.id);
    if (!existing) {
      location.assign('?id=' + saved.id);
      return;
    }
    Object.assign(existing, saved);
    organizations.sort((a, b) => a.name.localeCompare(b.name));
    render();
  }

  const editOrganization = initOrganizationEditor(find('organization-editor'), refresh);
  open.addEventListener('click', () => editOrganization());
  if (action === 'create') editOrganization();
  function render() {
    const review = possibleDuplicates(organizations);
    const visible = organizations.filter(org => {
      if (!matchesListSearch([org.name, org.website], search.value)) return false;
      const summary = org.maintenanceSummary || {};
      if (statusFilter.value === 'has-agreement') return org.agreements > 0;
      if (statusFilter.value === 'none') return org.agreements === 0;
      return !statusFilter.value || Number(summary[statusFilter.value]) > 0;
    });
    body.replaceChildren();
    for (const org of visible) {
      const row = body.insertRow();
      const name = row.insertCell();
      name.className = 'w-1/3 min-w-52 max-w-0';
      const nameLine = document.createElement('div');
      nameLine.className = 'flex items-center';
      name.append(nameLine);
      const swatch = document.createElement('button');
      swatch.type = 'button';
      swatch.className = 'mr-1 inline-grid size-6 shrink-0 cursor-pointer place-items-center [--button-radius:50%] rounded-full align-middle hover:bg-admin-blue/10 focus-visible:outline-2';
      swatch.title = 'Change Color for ' + org.name;
      swatch.setAttribute('aria-label', swatch.title);
      swatch.setAttribute('aria-haspopup', 'dialog');
      const dot = document.createElement('span');
      dot.className = 'size-3 rounded-full ring-1 ring-inset ring-black/15';
      dot.style.backgroundColor = org.color;
      swatch.append(dot);
      swatch.addEventListener('click', () => editOrganization(org, { colorOnly: true }));
      const label = document.createElement('span');
      label.className = 'truncate font-semibold text-admin-navy';
      label.title = org.name;
      label.textContent = org.name;
      nameLine.append(swatch, label);
      row.className = 'admin-table__interactive-row';
      row.tabIndex = 0;
      row.setAttribute('aria-label', 'View details for ' + org.name);
      const viewDetails = () => location.assign('?id=' + org.id);
      row.addEventListener('click', event => {
        if (!event.target.closest('a, button')) viewDetails();
      });
      row.addEventListener('keydown', event => {
        if (event.target !== row || !['Enter', ' '].includes(event.key)) return;
        event.preventDefault();
        viewDetails();
      });
      if (review.has(org)) {
        const hint = document.createElement('small');
        hint.className = 'ml-2 max-w-[45%] shrink-0 truncate text-amber-800';
        hint.textContent = 'Possible duplicate';
        hint.title = hint.textContent;
        nameLine.append(hint);
      }
      const site = row.insertCell();
      site.className = 'w-1/4 min-w-36 max-w-0 truncate';
      site.title = org.website || '';
      renderOrganization(site, org.website, org.website);
      for (const count of [org.contacts, org.projects]) {
        const cell = row.insertCell();
        cell.className = 'max-w-28 truncate';
        cell.textContent = count;
        cell.title = cell.textContent;
      }
      const maintenance = row.insertCell();
      const summary = org.maintenanceSummary || {};
      const priority = ['active', 'pending', 'expired', 'draft'];
      const status = priority.find(key => summary[key]);
      if (status) {
        const badge = document.createElement('span');
        badge.className = `audience-maintenance-status audience-maintenance-status--${status} max-w-[clamp(9rem,14vw,16rem)] truncate align-middle`;
        badge.textContent = `${status.replace('-', ' ').replace(/^./, c => c.toUpperCase())} (${summary[status]})`;
        badge.title = badge.textContent;
        maintenance.append(badge);
      } else {
        maintenance.textContent = '—';
      }
      const time = row.insertCell();
      time.className = 'max-w-36 truncate';
      time.textContent = duration(org.milliseconds);
      time.title = time.textContent;
      const { edit, remove } = addRowActions(row, org.name);
      edit.addEventListener('click', () => {
        error.textContent = '';
        editOrganization(org);
      });
      remove.addEventListener('click', () => deleteOrganization(org, remove, () => {
        organizations = organizations.filter(item => item.id !== org.id);
        render();
      }));
    }
    find('count').textContent = visible.length.toLocaleString();
    table.hidden = !visible.length;
    find('empty').hidden = !!visible.length;
    renderFilterChips(find('active-filters'), [['Search', search], ['Agreement Status', statusFilter]], render);
  }
  search.addEventListener('input', render);
  statusFilter.addEventListener('change', render);
  render();
  find('count').hidden = find('directory').hidden = false;
}

function list(key, records, render) {
  const ul = find(key);
  ul.replaceChildren();
  for (const record of records) {
    const item = document.createElement('li');
    item.className = 'flex flex-wrap items-center justify-between gap-2 py-3 wrap-anywhere';
    render(item, record);
    ul.append(item);
  }
  if (!records.length) {
    const empty = document.createElement('li');
    empty.className = 'py-3 text-admin-navy/70';
    empty.textContent = 'No ' + key + ' yet.';
    ul.append(empty);
  }
}

function detail(data) {
  const organization = data.organization;
  const { name, website, address } = organization;
  find('organization-heading').textContent = name;
  const dot = find('organization-color');
  dot.style.backgroundColor = organization.color;
  dot.hidden = !organization.color;
  find('back').hidden = false;
  renderOrganization(find('website'), website, website);
  find('address').textContent = address || '—';
  const total = data.projects.reduce((sum, p) => sum + p.milliseconds, 0);
  find('total').textContent = duration(total);
  if (data.projects.length) {
    find('total').append(' · ');
    link(find('total'), '/time/reports/?organization=' + id, 'View Reports');
  }
  find('add-contacts').href = '/contacts/?action=add&organization=' + id;
  find('add-projects').href = '/time/projects/?action=create&organization=' + id;
  find('add-agreements').href = '/maintenance-agreements/create/?organization=' + id;
  list('contacts', data.contacts, (item, contact) => {
    link(item, '/contacts/detail/?id=' + contact.id, contactLabel(contact));
    if (contact.email && (contact.firstName || contact.lastName)) item.append(contact.email);
  });
  list('projects', data.projects, (item, project) => {
    const anchor = link(item, '/time/projects/?edit=' + project.id, project.name);
    renderProjectLabel(anchor, project.name, project.color);
    const primary = data.contacts.find(person => person.id === project.contactId);
    if (primary) item.append(contactLabel(primary));
    item.append(duration(project.milliseconds));
  });
  list('agreements', data.agreements, (item, agreement) => {
    const route = agreement.status === 'draft' ? 'create' : 'detail';
    link(item, '/maintenance-agreements/' + route + '/?id=' + agreement.id, agreement.title || 'Maintenance Agreement');
    if (agreement.clientName) item.append(agreement.clientName);
    const status = agreement.signedAt ? 'active' : agreement.status === 'sent' ? 'pending' : agreement.status;
    const badge = document.createElement('span');
    badge.className = `audience-detail-status audience-detail-status--${status}`;
    badge.textContent = status.replace('-', ' ').replace(/^./, letter => letter.toUpperCase());
    item.append(badge);
  });
  const editOrganization = initOrganizationEditor(find('organization-editor'), () => location.reload());
  find('detail-edit').addEventListener('click', () => {
    find('error').textContent = '';
    editOrganization(organization);
  });
  const remove = find('detail-delete');
  remove.addEventListener('click', () => deleteOrganization(organization, remove, () => {
    location.replace(find('back').href);
  }));
  find('detail-actions').hidden = false;
  find('detail').hidden = false;
}

find('directory-actions').hidden = !!id;

try {
  if (!(await getUser())?.roles?.includes('admin')) {
    location.replace('/');
  } else {
    const data = await requestOrganizations(id ? '?id=' + encodeURIComponent(id) : '');
    if (id) detail(data);
    else directory(data.organizations);
    open.disabled = false;
  }
} catch (error) {
  find('error').textContent = error.message;
} finally {
  find('list-loader').hidden = true;
}
