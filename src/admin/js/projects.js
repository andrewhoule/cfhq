import { renderOrganization, renderProjectLabel } from './project-label.js';
import { getUser } from './neon-signup.bundle.js';
import { initProjectForm, loadProjectData } from './project-form.js';
import { createAdminFlash } from './admin-flash.js';
import { matchesListSearch } from './admin-list-search.js';
import { renderFilterChips } from './filter-chips.js';

const page = document.querySelector('[data-projects]');
const find = selector => page.querySelector(selector);
const dialog = find('dialog');
const form = find('form');
const create = find('[data-create-project]');
const cancel = find('[data-cancel-project]');
const search = find('[data-project-search]');
const status = find('[data-project-status]');
const flash = createAdminFlash(page);
const projects = [];
const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium' });
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
let sortKey = 'createdAt';
let ascending = false;
let resetProject;

function projectRow(project, person) {
  const name = [person?.firstName, person?.lastName].filter(Boolean).join(' ');
  const hours = project.budgetedHours;
  return {
    ...project,
    budgetLabel: hours == null ? '' : `${hours} ${hours === 1 ? 'hour' : 'hours'}`,
    spentLabel: (project.timeSpentMs / 3_600_000).toFixed(2) + 'h',
    dateLabel: date.format(new Date(project.createdAt)),
    contact: name || person?.email || person?.organization || 'Unknown contact',
    organization: project.organization || '',
    website: project.website || (person?.organizationId === project.organizationId ? person?.website : ''),
    email: person?.email || '',
  };
}

function render() {
  const visible = projects.filter(p => matchesListSearch([p.name, p.contact, p.organization, p.email, p.budgetLabel, p.spentLabel, p.dateLabel], search.value));
  visible.sort((a, b) => {
    if (sortKey === 'timeSpentMs') return (a.timeSpentMs - b.timeSpentMs) * (ascending ? 1 : -1);
    if (sortKey === 'budgetedHours') {
      if (a.budgetedHours == null || b.budgetedHours == null) {
        return Number(a.budgetedHours == null) - Number(b.budgetedHours == null);
      }
      return (a.budgetedHours - b.budgetedHours) * (ascending ? 1 : -1);
    }
    const order = sortKey === 'createdAt'
      ? Date.parse(a.createdAt) - Date.parse(b.createdAt)
      : collator.compare(a[sortKey], b[sortKey]);
    return ascending ? order : -order;
  });
  for (const button of page.querySelectorAll('[data-sort]')) {
    button.parentElement.setAttribute('aria-sort', button.dataset.sort === sortKey
      ? (ascending ? 'ascending' : 'descending') : 'none');
  }
  const body = find('tbody');
  body.replaceChildren();
  for (const project of visible) {
    const row = body.insertRow();
    renderProjectLabel(row.insertCell(), project.name, project.color);
    renderOrganization(row.insertCell(), project.organization, project.website);
    row.insertCell().textContent = project.budgetLabel || '—';
    const spent = row.insertCell();
    spent.className = 'whitespace-nowrap tabular-nums';
    spent.textContent = project.spentLabel;
    const edit = find('[data-edit-project]').content.firstElementChild.cloneNode(true);
    edit.setAttribute('aria-label', 'Edit Project ' + project.name);
    edit.addEventListener('click', () => openProject(project));
    row.insertCell().append(edit);
    row.className = 'admin-table__interactive-row';
    row.tabIndex = 0;
    row.addEventListener('click', event => {
      if (!event.target.closest('button, a')) openProject(project);
    });
    row.addEventListener('keydown', event => {
      if (event.target !== row || !['Enter', ' '].includes(event.key)) return;
      event.preventDefault();
      openProject(project);
    });
  }
  find('[data-project-count]').textContent = visible.length.toLocaleString();
  find('table').hidden = false;
  status.textContent = visible.length ? '' : projects.length ? 'No matching projects.' : 'No projects yet.';
  renderFilterChips(find('[data-active-filters]'), [['Search', search]], render);
}

function openProject(project = null) {
  resetProject(project);
  find('#project-heading').textContent = project ? 'Edit Project' : 'Create Project';
  flash.hide();
  dialog.showModal();
  find('#project-title').focus();
}

function projectSaved(project, contact, editing) {
  const updated = projectRow(project, contact);
  if (editing) {
    projects[projects.indexOf(editing)] = updated;
  } else {
    projects.unshift(updated);
    search.value = '';
  }
  dialog.close();
  render();
  flash.show('Project saved.');
}

cancel.addEventListener('click', () => dialog.close());
dialog.addEventListener('cancel', event => {
  if (cancel.disabled) event.preventDefault();
});

async function load() {
  if (!(await getUser())?.roles?.includes('admin')) {
    window.location.replace('/');
    return;
  }
  const { projects: records, contacts, organizations } = await loadProjectData();
  const byId = new Map(contacts.map(person => [person.id, person]));
  resetProject = initProjectForm(form, contacts, organizations, projectSaved);
  for (const project of records) projects.push(projectRow(project, byId.get(project.contactId)));
  render();
  find('[data-project-count]').hidden = false;
  search.addEventListener('input', render);
  for (const button of page.querySelectorAll('[data-sort]')) {
    button.addEventListener('click', () => {
      ascending = sortKey === button.dataset.sort ? !ascending : button.dataset.sort !== 'createdAt';
      sortKey = button.dataset.sort;
      render();
    });
  }
  create.disabled = false;
  create.addEventListener('click', () => openProject());
  const params = new URLSearchParams(location.search);
  const selected = projects.find(p => p.id === params.get('edit'));
  if (selected) {
    history.replaceState(null, '', location.pathname);
    openProject(selected);
  } else if (params.get('action') === 'create') {
    history.replaceState(null, '', location.pathname);
    openProject();
    if (params.has('organization')) {
      form.elements.organizationId.value = params.get('organization');
      form.elements.organizationId.dispatchEvent(new Event('change'));
    }
  }
}

load().catch(cause => {
  status.textContent = cause.message;
  status.className = 'text-admin-alert';
}).finally(() => { find('[data-list-loader]').hidden = true; });
