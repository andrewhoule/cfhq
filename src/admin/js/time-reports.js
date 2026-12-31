import { addOrganizationOptions, loadOrganizations } from './organization-fields.js';
import { renderFilterChips } from './filter-chips.js';
import { renderTimeChart } from './time-chart.js';
import { renderProjectLabel } from './project-label.js';
import { getUser } from './neon-signup.bundle.js';
import { duration } from './duration.js';

const page = document.querySelector('[data-time-reports]');
const find = name => page.querySelector(`[data-${name}]`);
const period = find('period');
const from = find('from');
const through = find('through');
const project = find('project');
const organization = find('organization');
let organizationsLoaded = false;
const results = find('results');
const status = find('report-status');
const loader = find('list-loader');
const table = page.querySelector('table');
const entryRange = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
let rows = [];
let request;

function dateValue(date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(value => String(value).padStart(2, '0')).join('-');
}

function renderFilters() {
  const filters = [];
  if (period.value !== 'month') {
    const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
    const range = period.value === 'custom' && from.value && through.value
      ? [from, through].map(input => date.format(new Date(input.value + 'T00:00:00'))).join(' – ')
      : undefined;
    filters.push(['Time Period', period, range]);
  }
  filters.push(['Organization', organization], ['Project', project]);
  renderFilterChips(find('active-filters'), filters, () => {
    if (!period.value) {
      period.value = 'month';
      applyPeriod();
    } else {
      render();
    }
  });
}

function applyPeriod() {
  if (period.value === 'custom') {
    renderFilters();
    from.focus();
    return;
  }
  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth();
  const monday = today.getDate() - (today.getDay() + 6) % 7;
  const ranges = {
    today: [today, today],
    week: [new Date(year, month, monday), new Date(year, month, monday + 6)],
    'last-week': [new Date(year, month, monday - 7), new Date(year, month, monday - 1)],
    month: [new Date(year, month, 1), new Date(year, month + 1, 0)],
    'last-month': [new Date(year, month - 1, 1), new Date(year, month, 0)],
    year: [new Date(year, 0, 1), new Date(year, 11, 31)],
  };
  const [start, end] = ranges[period.value];
  from.value = dateValue(start);
  through.value = dateValue(end);
  loadReport();
}

function renderEntryCount(cell, row) {
  if (row.entries === 1) {
    cell.textContent = '1';
    return;
  }
  const button = find('entry-toggle').content.firstElementChild.cloneNode(true);
  button.querySelector('span').textContent = row.entries.toLocaleString();
  button.setAttribute('aria-label', `${row.entries.toLocaleString()} Entries for ${row.name ?? 'No Project'}`);
  cell.append(button);

  const detail = table.tBodies[0].insertRow();
  detail.hidden = true;
  detail.id = 'report-entries-' + (row.id ?? 'none');
  button.setAttribute('aria-controls', detail.id);
  const container = detail.insertCell();
  container.colSpan = 3;
  container.className = 'bg-admin-navy/40';
  const list = document.createElement('ul');
  list.className = 'divide-y divide-admin-border px-2 sm:px-4';
  container.append(list);
  button.addEventListener('click', () => {
    if (!list.childElementCount) {
      const template = find('entry-detail').content.firstElementChild;
      for (const entry of row.details) {
        const item = template.cloneNode(true);
        const start = new Date(entry.startedAt);
        const end = new Date(entry.stoppedAt);
        item.querySelector('[data-description]').textContent = entry.description || 'No description';
        item.querySelector('[data-range]').textContent = entryRange.formatRange(start, end);
        item.querySelector('[data-duration]').textContent = duration(end - start);
        list.append(item);
      }
    }
    detail.hidden = !detail.hidden;
    button.setAttribute('aria-expanded', String(!detail.hidden));
  });
}

function render() {
  const projects = rows.filter(row => !organization.value || row.organizationId === organization.value);
  const previous = project.value;
  project.options.length = 2;
  project.options[1].hidden = project.options[1].disabled = !!organization.value;
  for (const row of projects) {
    if (row.id) project.add(new Option(row.name, row.id));
  }
  project.value = previous;
  if (project.selectedIndex < 0 || (organization.value && previous === 'none')) project.value = '';
  renderFilters();
  const selected = projects.filter(row => row.entries && (!project.value || (row.id ?? 'none') === project.value));
  let total = 0;
  const body = table.tBodies[0];
  body.replaceChildren();
  for (const row of selected) {
    total += row.milliseconds;
    const tr = body.insertRow();
    const name = tr.insertCell();
    name.className = 'wrap-anywhere';
    renderProjectLabel(name, row.name ?? 'No Project', row.color);
    renderEntryCount(tr.insertCell(), row);
    tr.insertCell().textContent = duration(row.milliseconds);
  }
  find('total').textContent = duration(total);
  renderTimeChart(page.querySelector('figure'), selected, total);
  table.hidden = !selected.length;
}

async function loadReport() {
  request?.abort();
  renderFilters();
  results.hidden = true;
  if (!from.value || !through.value || from.value > through.value) {
    loader.hidden = true;
    status.textContent = 'Choose a start date and an end date on or after it.';
    return;
  }
  // Use consecutive local midnights so daylight-saving transitions count correctly.
  const start = new Date(from.value + 'T00:00:00');
  const until = new Date(through.value + 'T00:00:00');
  until.setDate(until.getDate() + 1);
  request = new AbortController();
  const { signal } = request;
  status.textContent = '';
  loader.hidden = false;
  try {
    const params = new URLSearchParams({ view: 'report', from: start.toISOString(), until: until.toISOString() });
    const [response, choices] = await Promise.all([
      fetch('/.netlify/functions/time-entries?' + params, { signal }),
      organizationsLoaded ? null : loadOrganizations(),
    ]);
    if (!response.ok) throw new Error();
    const data = await response.json();
    if (signal.aborted) return;
    rows = data.projects;
    if (choices) {
      addOrganizationOptions(organization, choices);
      organization.value = new URLSearchParams(location.search).get('organization') || '';
      if (organization.selectedIndex < 0) organization.value = '';
      organizationsLoaded = true;
    }
    render();
    results.hidden = false;
  } catch {
    if (!signal.aborted) status.textContent = 'Unable to load tracked time. Please try again.';
  } finally {
    if (!signal.aborted) loader.hidden = true;
  }
}

if (!(await getUser().catch(() => null))?.roles?.includes('admin')) {
  window.location.replace('/');
} else {
  period.addEventListener('change', applyPeriod);
  for (const input of [from, through]) {
    input.addEventListener('change', () => {
      period.value = 'custom';
      loadReport();
    });
  }
  organization.addEventListener('change', render);
  project.addEventListener('change', render);
  applyPeriod();
}
