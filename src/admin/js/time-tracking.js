import { renderProjectLabel } from './project-label.js';
import { initTimer } from './timer.js';
import { getUser } from './neon-signup.bundle.js';
import { initProjectForm, loadProjectData } from './project-form.js';
import { createAdminFlash } from './admin-flash.js';
import { contactLabel, createSearchPicker } from './contact-picker.js';

const page = document.querySelector('[data-time-tracking]');
const field = page.querySelector('#time-project');
const container = page.querySelector('[data-project-picker]');
const dialog = page.querySelector('[data-project-dialog]');
const form = dialog.querySelector('form');
const cancel = form.querySelector('[data-cancel-project]');
const flash = createAdminFlash(page);

async function load() {
  if (!(await getUser())?.roles?.includes('admin')) {
    window.location.replace('/');
    return;
  }
  const { projects, contacts, organizations } = await loadProjectData();
  const byId = new Map(contacts.map(person => [person.id, person]));
  let previousProject;
  page.querySelector('[data-timer-form]').addEventListener('reset', () => {
    previousProject = undefined;
    flash.hide();
  });

  function labelFor(project) {
    const contact = byId.get(project.contactId);
    const client = contact && contact.organizationId === project.organizationId
      ? contactLabel(contact) : project.organization;
    return client ? `${project.name} — ${client}` : project.name;
  }

  const picker = createSearchPicker(container, {
    labelFor,
    renderOption(option, label, project) {
      renderProjectLabel(option, project.name, project.color);
      option.append(label.slice(project.name.length));
    },
    placeholder: 'Search projects',
    invalidMessage: 'Choose a project or create a new one.',
    create: {
      label: name => name ? `+ Create Project “${name}”` : '+ Create Project',
      open(name) {
        flash.hide();
        resetProject();
        const title = form.querySelector('#project-title');
        title.value = name;
        dialog.showModal();
        title.focus();
      },
    },
  });

  function refreshProjects() {
    projects.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    picker.setChoices(projects);
  }

  function closeForm(project) {
    dialog.close();
    if (!picker.setSelected(project)) picker.clear();
    field.focus();
  }

  const resetProject = initProjectForm(form, contacts, organizations, (project, contact) => {
    if (contact) byId.set(contact.id, contact);
    projects.push(project);
    refreshProjects();
    closeForm(project);
    flash.show('Project saved.');
  }, page.querySelector('[data-contact-dialog]'));

  cancel.addEventListener('click', () => closeForm(previousProject));
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    if (!cancel.disabled) closeForm(previousProject);
  });
  field.addEventListener('change', () => {
    if (picker.value() || !field.value) previousProject = picker.value();
  });
  field.addEventListener('click', () => {
    if (picker.value()) field.select();
  });
  refreshProjects();
  initTimer(page, picker);
}

load().catch(() => {
  page.querySelector('[data-list-loader]').hidden = true;
  field.placeholder = 'Projects unavailable';
  page.querySelector('[data-load-error]').textContent = 'Unable to load projects or contacts. Refresh to try again.';
});
