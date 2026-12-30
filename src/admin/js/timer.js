import { renderOrganization, renderProjectLabel } from './project-label.js';
import { confirmAdminAction } from './admin-confirmation.js';
import { duration } from './duration.js';

function localTime(value) {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
}

export function initTimer(page, picker, editPicker) {
  const find = selector => page.querySelector(selector);
  const description = find('#time-description');
  const fields = find('[data-timer-fields]');
  const projectField = find('#time-project');
  let draft;
  const editor = find('[data-edit-entry-dialog]');
  const editForm = editor.querySelector('form');
  const editError = editor.querySelector('[role="alert"]');
  let editing;
  const form = find('[data-timer-form]');
  const projectDialog = find('[data-project-dialog]');
  const button = find('[data-timer]');
  const status = find('[data-time-status]');
  const error = find('[data-load-error]');
  const days = find('[data-time-days]');
  const dayTemplate = find('[data-time-day]');
  const date = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' });
  const time = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' });
  const formatTime = timestamp => time.format(timestamp).replace(/\s+(?=[ap]m$)/i, '');
  let active = null;
  let interval;
  let pending = false;
  let ready = false;

  function updateControls() {
    const running = Boolean(active);
    button.disabled = pending || !ready;
    fields.disabled = running || pending || !ready;
    for (const field of editForm.elements) field.disabled = pending;
    for (const action of days.querySelectorAll('button')) {
      action.disabled = button.disabled || (running && action.hasAttribute('data-resume')) || action.hasAttribute('data-requires-stop');
    }
    button.classList.toggle('admin-button--danger', running);
    button.classList.toggle('admin-button--green', !running);
    button.querySelector('path').setAttribute('d', running ? 'M4 4h16v16H4z' : 'M5 3v18l16-9z');
    find('[data-timer-label]').textContent = running ? 'Stop Timer' : 'Start Timer';
  }

  let saves = Promise.resolve();

  async function requestTimer(action) {
    const response = await fetch('/.netlify/functions/time-entries', action ? {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(action),
    } : {});
    return { ok: response.ok, data: await response.json() };
  }

  function addTimeEditor(entry, cells, spent, label) {
    const inputs = cells.map((cell, index) => {
      const key = index ? 'stoppedAt' : 'startedAt';
      const name = index ? 'End Time' : 'Start Time';
      cell.replaceChildren(find('[data-inline-time]').content.cloneNode(true));
      const trigger = cell.querySelector('button');
      const input = cell.querySelector('input');
      trigger.title = 'Edit ' + name;
      input.setAttribute('aria-label', name);
      trigger.addEventListener('click', () => {
        for (const item of inputs) {
          item.input.value = localTime(entry[item.key]).slice(11, 16);
          item.input.hidden = false;
          item.trigger.hidden = true;
        }
        input.focus();
      });
      input.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== 'Escape') return;
        event.preventDefault();
        if (event.key === 'Escape') input.value = localTime(entry[key]).slice(11, 16);
        input.blur();
        trigger.focus();
      });
      input.addEventListener('blur', event => {
        const original = localTime(entry[key]);
        if (input.value !== original.slice(11, 16)) {
          const local = original.slice(0, 11) + input.value;
          const changed = new Date(local);
          const start = index ? Date.parse(entry.startedAt) : changed.getTime();
          const end = index ? changed.getTime() : Date.parse(entry.stoppedAt);
          if (!input.validity.valid || !Number.isFinite(changed.getTime()) || localTime(changed).slice(0, 16) !== local) {
            error.textContent = 'Time not saved. Choose a valid local time.';
          } else if (end <= start) {
            error.textContent = 'Time not saved. End time must be after start time. Use More → Edit to change dates.';
          } else {
            save(key, changed.toISOString());
          }
          input.value = localTime(entry[key]).slice(11, 16);
        }
        if (inputs.some(item => item.input === event.relatedTarget)) return;
        for (const item of inputs) {
          item.input.hidden = true;
          item.trigger.hidden = false;
        }
      });
      return { key, input, trigger, name };
    });

    function refresh() {
      for (const { key, trigger, name } of inputs) {
        trigger.textContent = formatTime(Date.parse(entry[key]));
        trigger.setAttribute('aria-label', 'Edit ' + name + ': ' + trigger.textContent + ', ' + label);
      }
      spent.textContent = duration(Date.parse(entry.stoppedAt) - Date.parse(entry.startedAt));
    }

    // Serialize quick edits without replacing the row or interrupting the next field.
    const confirmed = { startedAt: entry.startedAt, stoppedAt: entry.stoppedAt };
    function save(key, value) {
      entry[key] = value;
      refresh();
      error.textContent = '';
      saves = saves.then(async () => {
        try {
          const { ok, data } = await requestTimer({ action: 'edit', id: entry.id, ...confirmed, [key]: value });
          if (!ok) throw new Error(data.error || 'Unable to save time.');
          confirmed[key] = value;
        } catch (cause) {
          if (entry[key] === value) entry[key] = confirmed[key];
          refresh();
          error.textContent = cause.message || 'Unable to save time.';
        }
      });
    }
    refresh();
  }

  function render({ active: current, entries, serverTime }) {
    if (current && current.id !== active?.id) {
      // Preserve unsaved input when resuming a different entry or starting in another tab.
      draft ??= { description: description.value, project: picker.value(), search: projectField.value };
      description.value = current.description;
      picker.clear();
      if (current.projectId && !picker.setSelected({ id: current.projectId })) {
        projectField.value = current.projectName || '';
      }
    } else if (!current && active) {
      form.reset();
      picker.clear();
      if (draft) {
        description.value = draft.description;
        if (draft.project) picker.setSelected(draft.project);
        else if (draft.search) {
          projectField.value = draft.search;
          projectField.setCustomValidity('Choose a project or create a new one.');
        }
      }
      draft = undefined;
    }
    active = current;
    clearInterval(interval);
    const rows = active
      ? [active, ...entries].sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt))
      : entries;

    days.replaceChildren();
    let day;
    let group;
    for (const entry of rows) {
      const started = Date.parse(entry.startedAt);
      const running = entry === active;
      const entryDay = date.format(started);
      if (day !== entryDay) {
        day = entryDay;
        const table = dayTemplate.content.firstElementChild.cloneNode(true);
        table.caption.textContent = day;
        group = table.tBodies[0];
        days.append(table);
      }
      const row = group.insertRow();
      const work = row.insertCell();
      work.className = 'truncate';
      work.title = entry.description || '';
      work.textContent = entry.description || '—';
      const project = row.insertCell();
      project.className = 'truncate';
      project.title = entry.projectName || '';
      renderProjectLabel(project, entry.projectName || '—', entry.projectColor);
      const organization = row.insertCell();
      organization.className = 'truncate';
      organization.title = entry.organization || '';
      renderOrganization(organization, entry.organization, entry.website);
      const startCell = row.insertCell();
      const endCell = row.insertCell();
      startCell.textContent = formatTime(started);
      endCell.textContent = running ? 'Running' : formatTime(Date.parse(entry.stoppedAt));
      const spent = row.insertCell();
      spent.className = 'tabular-nums';
      const actions = row.insertCell();
      actions.className = 'admin-table__actions';
      const label = [entry.description, entry.projectName, entryDay, formatTime(started)].filter(Boolean).join(' · ');
      actions.append(find('[data-entry-actions]').content.cloneNode(true));
      const resume = actions.querySelector('[data-resume]');
      const edit = actions.querySelector('[data-edit-entry]');
      const remove = actions.querySelector('[data-delete-entry]');
      const more = actions.querySelector('[data-entry-more]');
      const menu = actions.querySelector('[data-entry-menu]');
      more.setAttribute('aria-label', 'More Actions: ' + label);
      more.popoverTargetElement = menu;
      menu.addEventListener('toggle', () => {
        if (!menu.matches(':popover-open')) return;
        const rect = more.getBoundingClientRect();
        menu.style.left = Math.max(8, rect.right - menu.offsetWidth) + 'px';
        menu.style.top = (rect.bottom + menu.offsetHeight + 12 <= innerHeight
          ? rect.bottom + 4 : Math.max(8, rect.top - menu.offsetHeight - 4)) + 'px';
      });
      menu.addEventListener('click', event => {
        if (event.target.closest('button')) {
          menu.hidePopover();
          more.focus();
        }
      }, true);
      if (running) {
        spent.setAttribute('role', 'timer');
        spent.setAttribute('aria-label', 'Elapsed time');
        const start = Date.now() - (Date.parse(serverTime) - started);
        const tick = () => {
          spent.textContent = duration(Date.now() - start);
        };
        tick();
        interval = setInterval(tick, 1000);
        resume.replaceWith(find('[data-stop-action]').content.cloneNode(true));
        edit.dataset.requiresStop = remove.dataset.requiresStop = '';
        menu.querySelector('[data-stop-note]').hidden = false;
        const stop = actions.querySelector('[data-stop-entry]');
        stop.setAttribute('aria-label', 'Stop Timer: ' + label);
        stop.addEventListener('click', () => sync({ action: 'stop', id: entry.id }));
        continue;
      }
      addTimeEditor(entry, [startCell, endCell], spent, label);
      resume.setAttribute('aria-label', 'Resume Timer: ' + label);
      edit.setAttribute('aria-label', 'Edit Time Entry: ' + label);
      edit.addEventListener('click', () => {
        editing = entry;
        editError.textContent = '';
        find('[data-entry-summary]').textContent = entry.description || '';
        editPicker.clear();
        if (!editPicker.setSelected({ id: entry.projectId })) {
          editError.textContent = 'Refresh to load the current project, or choose a different one.';
          find('#edit-time-project').setCustomValidity(editError.textContent);
        }
        editForm.elements.startedAt.value = localTime(entry.startedAt);
        editForm.elements.stoppedAt.value = localTime(entry.stoppedAt);
        editor.showModal();
      });
      remove.setAttribute('aria-label', 'Delete Time Entry: ' + label);
      resume.addEventListener('click', () => sync({ action: 'resume', id: entry.id }));
      remove.addEventListener('click', async () => {
        const confirmed = await confirmAdminAction(`Delete “${label}”? This cannot be undone.`, {
          title: 'Delete Time Entry', confirmLabel: 'Delete',
        });
        if (confirmed) sync({ action: 'delete', id: entry.id });
      });
    }
    status.hidden = rows.length > 0;
  }

  async function sync(action) {
    if (pending || projectDialog.open) return;
    if (!action && (editor.open || days.querySelector('input:not([hidden])'))) return;
    pending = true;
    updateControls();
    error.textContent = '';
    try {
      await saves;
      const { ok, data } = await requestTimer(action);
      if (data.serverTime) {
        render(data);
        ready = true;
      }
      if (!ok) throw new Error(data.error || 'Could not update the timer.');
      if (['start', 'resume', 'stop'].includes(action?.action)) {
        document.dispatchEvent(new Event('notifications-changed'));
      }
      if (action?.action === 'edit') editor.close();
      if (action?.action === 'start') draft = undefined;
    } catch (cause) {
      const target = editor.open ? editError : error;
      target.textContent = cause.message || 'Unable to load the timer.';
    } finally {
      pending = false;
      updateControls();
    }
  }

  find('[data-cancel-edit]').addEventListener('click', () => editor.close());
  editor.addEventListener('cancel', event => {
    if (pending) event.preventDefault();
  });
  editForm.addEventListener('submit', event => {
    event.preventDefault();
    const action = { action: 'edit', id: editing.id };
    const projectId = editPicker.value()?.id ?? null;
    if (projectId !== editing.projectId) action.projectId = projectId;
    for (const key of ['startedAt', 'stoppedAt']) {
      const field = editForm.elements[key];
      const value = field.value.length === 16 ? field.value + ':00' : field.value;
      const date = new Date(value);
      if (!Number.isFinite(date.getTime()) || localTime(date) !== value) {
        editError.textContent = 'Choose a valid local date and time.';
        field.focus();
        return;
      }
      // Preserve the exact instant for unchanged fields, including milliseconds.
      action[key] = value === localTime(editing[key]) ? editing[key] : date.toISOString();
    }
    if (Date.parse(action.stoppedAt) <= Date.parse(action.startedAt)) {
      editError.textContent = 'Enter an end time after the start time.';
      editForm.elements.stoppedAt.focus();
      return;
    }
    editError.textContent = '';
    sync(action);
  });

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (button.disabled) return;
    if (active) return sync({ action: 'stop', id: active.id });
    sync({ action: 'start', description: description.value, projectId: picker.value()?.id });
  });
  function dismissMenu() {
    days.querySelector(':popover-open')?.hidePopover();
  }
  days.addEventListener('scroll', dismissMenu);
  window.addEventListener('scroll', dismissMenu);
  window.addEventListener('resize', dismissMenu);
  window.addEventListener('focus', () => sync());
  window.addEventListener('pageshow', event => { if (event.persisted) sync(); });
  sync().finally(() => { find('[data-list-loader]').hidden = true; });
}
