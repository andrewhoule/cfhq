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
  let finishProject;

  function initProjectPicker(wrapper) {
    const input = wrapper.querySelector('[data-recipient-search]');
    const dot = document.createElement('span');
    dot.className = 'pointer-events-none absolute top-1/2 left-3 size-3 -translate-y-1/2 rounded-full ring-1 ring-inset ring-black/15';
    dot.setAttribute('aria-hidden', 'true');
    dot.hidden = true;
    input.after(dot);

    function showColor(color) {
      dot.hidden = !color;
      dot.style.backgroundColor = color || '';
      input.classList.toggle('pl-8', Boolean(color));
    }

    let previousProject;
    const selection = createSearchPicker(wrapper, {
      labelFor: project => project.organization ? `${project.name} (${project.organization})` : project.name,
      extraSearch(project) {
        const contact = byId.get(project.contactId);
        return contact && contact.organizationId === project.organizationId ? contactLabel(contact) : '';
      },
      renderOption(option, label, project) {
        renderProjectLabel(option, project.name, project.color);
        option.append(label.slice(project.name.length));
      },
      placeholder: 'Search projects',
      invalidMessage: 'Choose a project or create a new one.',
      create: {
        sticky: true,
        label: name => name ? `+ Create Project “${name}”` : '+ Create Project',
        open(name) {
          // Return the result only to the picker that opened the shared dialog.
          finishProject = (project = previousProject) => {
            dialog.close();
            if (!selection.setSelected(project)) selection.clear();
            input.focus();
          };
          flash.hide();
          resetProject();
          const title = form.querySelector('#project-title');
          title.value = name;
          dialog.showModal();
          title.focus();
        },
      },
    });
    input.form.addEventListener('reset', () => {
      showColor();
      previousProject = undefined;
      flash.hide();
    });
    input.addEventListener('input', () => showColor());
    input.addEventListener('change', () => {
      showColor(selection.value()?.color);
      if (selection.value() || !input.value) previousProject = selection.value();
    });
    input.addEventListener('click', () => {
      if (selection.value()) input.select();
    });
    return {
      ...selection,
      clear() {
        selection.clear();
        showColor();
      },
    };
  }

  const picker = initProjectPicker(container);
  const editPicker = initProjectPicker(page.querySelector('[data-edit-project-picker]'));

  function refreshProjects() {
    projects.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    picker.setChoices(projects);
    editPicker.setChoices([...projects, { id: null, name: 'No Project' }]);
  }

  const resetProject = initProjectForm(form, contacts, organizations, (project, contact) => {
    if (contact) byId.set(contact.id, contact);
    projects.push(project);
    refreshProjects();
    finishProject(project);
    flash.show('Project saved.');
  }, page.querySelector('[data-contact-dialog]'));

  cancel.addEventListener('click', () => finishProject());
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    if (!cancel.disabled) finishProject();
  });
  refreshProjects();
  initTimer(page, picker, editPicker);
}

load().catch(() => {
  page.querySelector('[data-list-loader]').hidden = true;
  field.placeholder = 'Projects unavailable';
  page.querySelector('[data-load-error]').textContent = 'Unable to load projects or contacts. Refresh to try again.';
});
