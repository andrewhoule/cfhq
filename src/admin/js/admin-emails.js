import { requestEmailAdmin as request } from './admin-email-api.js';
import { createTagPicker } from './tag-picker.js';
import { attachDevelopmentSync } from './dev-data-sync.js';
import { confirmAdminAction } from './admin-confirmation.js';

const page = document.querySelector('[data-email-admin]');
const find = (name) => page.querySelector(`[data-${name}]`);
const editor = find('email-editor');
const list = find('email-list');
const listHeading = find('email-list-heading');
const listTitle = listHeading.querySelector('h1');
const form = find('email-form');
const testForm = find('email-test');
const laterToggle = find('send-later-toggle');
const scheduleModal = find('schedule-modal');
const closeScheduleModal = find('close-schedule-modal');
const testToggle = find('send-test-toggle');
const fields = form.elements;
const editorHeading = find('editor-heading');
const pageStatus = find('email-status');
const listLoader = find('list-loader');
const editorStatus = find('editor-status');
const emailToast = find('email-toast');
const emailToastMessage = find('email-toast-message');
const emailToastIcon = find('email-toast-icon');
const recipientCount = find('recipient-count');
const saveDraft = find('save-draft');
const cancelSchedule = find('cancel-schedule');
const tagPicker = createTagPicker(find('tag-picker'), {
  onChange() {
    updateRecipientCount();
    updateSaveDraft();
  },
});
const senderFields = ['fromName', 'fromEmail', 'replyToEmail'];
const messageFields = [...senderFields, 'subject', 'html'];
const fieldNames = ['name', 'recipientMode', 'addresses', ...messageFields];
const actionIcons = {
  Edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  View: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/>',
  Delete: '<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v5M14 11v5"/>',
};
const statusColors = {
  Draft: 'bg-admin-border/50 text-admin-navy',
  Scheduled: 'bg-admin-creamsicle/40 text-admin-coffee',
  Sent: 'bg-green-100 text-green-800',
};
let state;
let editing;
let createId;
let countTimer;
let countRequest = 0;
let emailToastTimer;
let statsRequest;
let savedDraftFields;

const status = (element, message, error = false) => {
  element.textContent = message;
  element.dataset.error = String(error);
};

function showEmailToast(message, error = false) {
  clearTimeout(emailToastTimer);
  emailToast.classList.toggle('border-green-300', !error);
  emailToast.classList.toggle('bg-green-50', !error);
  emailToast.classList.toggle('text-green-900', !error);
  emailToast.classList.toggle('border-red-300', error);
  emailToast.classList.toggle('bg-red-50', error);
  emailToast.classList.toggle('text-red-900', error);
  emailToastIcon.classList.toggle('text-green-700', !error);
  emailToastIcon.classList.toggle('text-red-700', error);
  emailToastIcon.innerHTML = error
    ? '<circle cx="12" cy="12" r="9"/><path d="M12 8v5m0 3h.01"/>'
    : '<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 4.5-5"/>';
  emailToast.setAttribute('role', error ? 'alert' : 'status');
  emailToast.hidden = false;
  emailToastMessage.textContent = message;
  emailToastTimer = setTimeout(() => { emailToast.hidden = true; }, 5000);
}

const formatDate = (value) => new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const sendTo = (email) => {
  if (email.recipientMode === 'tags') return email.tags.join(', ') || 'No tags selected';
  if (email.recipientMode === 'addresses') return email.addresses || 'No addresses entered';
  return 'All audience members';
};

function actionButton(label, name, action) {
  const element = document.createElement('button');
  element.type = 'button';
  element.className = 'admin-table__action admin-table__action--icon';
  if (label === 'Delete') element.classList.add('admin-table__action--delete');
  element.title = label;
  element.setAttribute('aria-label', `${label} ${name}`);
  element.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${actionIcons[label]}</svg>`;
  element.addEventListener('click', action);
  return element;
}

function renderEmails() {
  const { emails } = state;
  const rows = find('email-rows');
  rows.replaceChildren();
  const count = emails.length;
  find('email-count').textContent = `${count.toLocaleString()} ${count === 1 ? 'email' : 'emails'}`;
  find('empty-emails').hidden = count > 0;
  find('email-table').hidden = count === 0;

  for (const email of emails) {
    const row = rows.insertRow();
    const sent = email.status === 'Sent';
    const actionLabel = sent || email.deliveryStarted ? 'View' : 'Edit';
    const open = () => {
      if (sent) {
        openStats(email);
      } else if (!find('new-email').disabled) openEditor(email);
    };
    row.className = 'admin-table__interactive-row';
    row.tabIndex = 0;
    row.setAttribute('aria-label', `${actionLabel} ${email.name}`);
    row.addEventListener('click', (event) => {
      if (!event.target.closest('button, a')) open();
    });
    row.addEventListener('keydown', (event) => {
      if (event.target !== row || !['Enter', ' '].includes(event.key)) return;
      event.preventDefault();
      open();
    });
    const name = row.insertCell();
    name.textContent = email.name;
    if (email.subject) {
      const subject = document.createElement('small');
      subject.className = 'mt-1 text-admin-navy/70';
      subject.textContent = email.subject;
      name.append(subject);
    }
    const summary = row.insertCell();
    const badge = document.createElement('span');
    badge.className = `inline-block rounded-full px-2 py-0.75 text-[0.78rem] leading-tight font-bold ${statusColors[email.status] || ''}`;
    badge.textContent = email.status;
    summary.append(badge);
    const detail = email.deliveryNote || (email.status === 'Scheduled' ? formatDate(email.scheduledAt)
      : email.status === 'Sent' ? formatDate(email.sentAt) : '');
    if (detail) {
      const note = document.createElement('small');
      note.className = 'mt-1 text-admin-navy/70';
      note.textContent = detail;
      summary.append(note);
    }
    row.insertCell().textContent = sendTo(email);
    const actions = document.createElement('div');
    actions.className = 'admin-table__action-list';
    actions.append(actionButton(actionLabel, email.name, open));
    if (email.status !== 'Sent') {
      const remove = actionButton('Delete', email.name, () => deleteEmail(email));
      remove.disabled = !email.canDelete;
      actions.append(remove);
    }
    const actionsCell = row.insertCell();
    actionsCell.className = 'admin-table__actions';
    actionsCell.append(actions);
  }
}

function setDefaultPlaceholders() {
  for (const name of senderFields) {
    fields[name].placeholder = state.settings[name] || 'No default set';
  }
}

function updateEditorFields() {
  find('recipient-tags').hidden = fields.recipientMode.value !== 'tags';
  find('recipient-addresses').hidden = fields.recipientMode.value !== 'addresses';
}

function setDisclosure(button, panel, isOpen) {
  button.setAttribute('aria-expanded', String(isOpen));
  panel.hidden = !isOpen;
}

function updateRecipientCount(delay = 0) {
  clearTimeout(countTimer);
  const current = ++countRequest;
  recipientCount.textContent = 'Counting eligible recipients…';
  const email = {
    recipientMode: fields.recipientMode.value,
    addresses: fields.addresses.value,
    tags: tagPicker.values(),
  };
  countTimer = setTimeout(async () => {
    try {
      const { count } = await request({ action: 'count', email });
      if (current === countRequest) {
        recipientCount.textContent = `${count.toLocaleString()} ${count === 1 ? 'Recipient' : 'Recipients'}`;
      }
    } catch (error) {
      if (current === countRequest) recipientCount.textContent = error.message;
    }
  }, delay);
}

function setEditorOpen(isOpen) {
  editor.hidden = !isOpen;
  list.hidden = isOpen;
  listHeading.hidden = isOpen;
}

const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });

async function openStats(email) {
  statsRequest?.abort();
  const controller = new AbortController();
  statsRequest = controller;
  const panel = find('campaign-stats');
  const title = find('stats-title');
  const message = find('stats-status');
  const preview = find('stats-preview');

  list.hidden = true;
  listHeading.hidden = true;
  status(pageStatus, '');
  title.textContent = email.name;
  find('stats-subject').textContent = email.subject;
  find('stats-date').textContent = email.sentAt ? `Sent ${formatDate(email.sentAt)}` : '';
  preview.hidden = !email.html?.trim();
  preview.onclick = () => previewEmail(email.html);
  find('stats-sent-label').textContent = 'Sent';
  for (const metric of ['stats-sent', 'stats-opens', 'stats-clicks', 'stats-unsubscribed']) find(metric).textContent = '—';
  status(message, 'Loading delivery stats…');
  panel.hidden = false;
  title.focus();

  try {
    const { stats } = await request(null, { statsId: email.id, signal: controller.signal });
    if (controller.signal.aborted) return;
    const count = stats.sent ?? stats.accepted;
    find('stats-sent-label').textContent = stats.sent == null && count != null ? `Accepted by ${stats.provider || 'Mailjet'}` : 'Sent';
    find('stats-sent').textContent = count?.toLocaleString() ?? '—';
    find('stats-opens').textContent = stats.openRate == null ? '—' : percent.format(stats.openRate);
    find('stats-clicks').textContent = stats.clickRate == null ? '—' : percent.format(stats.clickRate);
    find('stats-unsubscribed').textContent = stats.unsubscribed?.toLocaleString() ?? '—';
    status(message, stats.provider === 'MailHog' ? 'Tracking statistics are unavailable for local email.'
      : stats.sent == null ? 'Mailjet tracking data is currently unavailable.'
      : stats.sent === 0 ? 'Mailjet has recorded no sent messages yet.'
        : 'Rates use unique tracked opens and clicks as a percentage of sent emails.');
  } catch (error) {
    if (!controller.signal.aborted) status(message, error.message, true);
  }
}

find('back-from-stats').addEventListener('click', (event) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  statsRequest?.abort();
  statsRequest = null;
  find('campaign-stats').hidden = true;
  setEditorOpen(false);
  listTitle.focus();
});

function updateEditorHeading() {
  editorHeading.setAttribute('aria-label', fields.name.value.trim() || fields.name.placeholder);
}

function selectEmailTitle() {
  fields.name.focus();
  fields.name.select();
}

function draftFields() {
  return JSON.stringify([
    ...fieldNames.map((name) => name === 'html' ? fields[name].value : fields[name].value.trim()),
    fields.scheduledAt.value,
    tagPicker.values().sort(),
  ]);
}

function updateSaveDraft() {
  const requiredFieldsComplete = ['name', 'subject', 'html'].every((name) => fields[name].value.trim());
  const scheduleTime = new Date(fields.scheduledAt.value).getTime();
  saveDraft.disabled = fields.name.readOnly || !requiredFieldsComplete || draftFields() === savedDraftFields;
  find('send-now').disabled = !requiredFieldsComplete;
  laterToggle.disabled = !requiredFieldsComplete;
  find('schedule-later').disabled = !requiredFieldsComplete || !Number.isFinite(scheduleTime) || scheduleTime <= Date.now();
}

function openEditor(email) {
  editing = email;
  createId = email ? null : crypto.randomUUID();
  form.reset();
  fields.scheduledAt.required = false;
  fields.subject.required = true;
  fields.html.required = true;
  if (email) {
    for (const name of fieldNames) fields[name].value = email[name] ?? '';
    if (email?.scheduledAt) {
      const local = new Date(email.scheduledAt);
      const adjusted = new Date(local.getTime() - local.getTimezoneOffset() * 60000);
      fields.scheduledAt.value = adjusted.toISOString().slice(0, 16);
    }
  } else {
    for (const name of senderFields) fields[name].value = state.settings[name] ?? '';
  }

  tagPicker.reset(state.tags, email?.tags);

  setDefaultPlaceholders();
  updateEditorFields();
  updateRecipientCount();
  const readOnly = Boolean(email?.deliveryStarted);
  find('email-fields').disabled = readOnly;
  fields.name.readOnly = readOnly;
  find('send-actions').hidden = readOnly || email?.status === 'Scheduled';
  saveDraft.hidden = readOnly;
  cancelSchedule.hidden = readOnly || email?.status !== 'Scheduled';
  savedDraftFields = draftFields();
  updateSaveDraft();
  testToggle.hidden = readOnly;
  if (scheduleModal.open) scheduleModal.close();
  setDisclosure(testToggle, testForm, false);
  testForm.reset();
  status(find('test-status'), '');
  setEditorOpen(true);
  updateEditorHeading();
  status(pageStatus, '');
  status(editorStatus, email?.deliveryNote || '');
  if (email) editorHeading.focus();
  else selectEmailTitle();
}

async function loadEmails() {
  listLoader.hidden = false;
  try {
    state = await request();
    setDefaultPlaceholders();
    renderEmails();
    find('email-content').hidden = false;
    find('email-count').hidden = false;
    find('new-email').hidden = false;
  } finally {
    listLoader.hidden = true;
  }
}

async function deleteEmail(email) {
  if (!await confirmAdminAction(`Delete “${email.name}”?`, {
    title: 'Delete email',
    confirmLabel: 'Delete',
  })) return;
  try {
    await request({ action: 'delete', id: email.id, revision: email.revision });
    state.emails = state.emails.filter((record) => record.id !== email.id);
    if (editing?.id === email.id) setEditorOpen(false);
    renderEmails();
    showEmailToast('Email deleted.');
  } catch (error) {
    showEmailToast(error.message, true);
  }
}

find('timezone').textContent = `Time zone: ${Intl.DateTimeFormat().resolvedOptions().timeZone}`;
find('new-email').addEventListener('click', () => openEditor());
find('preview-email').addEventListener('click', (event) => {
  event.preventDefault();
  if (!fields.html.value.trim()) {
    status(editorStatus, 'Add HTML content to preview the email.', true);
    return;
  }
  previewEmail(fields.html.value);
});

function previewEmail(html) {
  const frame = document.createElement('iframe');
  frame.title = 'Email preview';
  frame.setAttribute('sandbox', '');
  frame.srcdoc = html;
  const preview = new Blob([
    '<!doctype html><html lang="en"><meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<meta name="referrer" content="no-referrer"><title>Email preview</title>',
    '<style>body{margin:0}iframe{display:block;width:100%;height:100vh;border:0}</style>',
    frame.outerHTML,
    '</html>',
  ], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(preview);
  window.open(url, '_blank', 'noopener,noreferrer');
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

find('back-to-emails').addEventListener('click', (event) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  const newEmail = find('new-email');
  if (newEmail.disabled) return;
  setEditorOpen(false);
  listTitle.focus();
});
fields.recipientMode.addEventListener('change', () => {
  updateEditorFields();
  updateRecipientCount();
});
fields.addresses.addEventListener('input', () => updateRecipientCount(300));
fields.name.addEventListener('input', updateEditorHeading);
fields.name.addEventListener('input', updateSaveDraft);
form.addEventListener('input', updateSaveDraft);
form.addEventListener('change', updateSaveDraft);
fields.scheduledAt.addEventListener('input', () => {
  status(find('schedule-status'), '');
  updateSaveDraft();
});
fields.scheduledAt.addEventListener('change', () => {
  status(find('schedule-status'), '');
  updateSaveDraft();
});
find('edit-email-name').addEventListener('click', selectEmailTitle);

laterToggle.addEventListener('click', () => {
  fields.scheduledAt.required = true;
  scheduleModal.showModal();
  fields.scheduledAt.focus();
});

scheduleModal.addEventListener('close', () => { fields.scheduledAt.required = false; });
closeScheduleModal.addEventListener('click', () => scheduleModal.close());

testToggle.addEventListener('click', () => {
  setDisclosure(testToggle, testForm, testForm.hidden);
  if (!testForm.hidden) testForm.elements.testAddress.focus();
});

testForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const currentEditor = editing ?? createId;
  const submit = testForm.querySelector('button');
  const testStatus = find('test-status');
  const address = testForm.elements.testAddress.value.trim();
  const email = Object.fromEntries(messageFields.map((name) => [name, fields[name].value]));
  submit.disabled = true;
  status(testStatus, 'Sending test email…');
  try {
    await request({ action: 'test', address, email });
    if ((editing ?? createId) === currentEditor) {
      status(testStatus, '');
      showEmailToast(`Test email sent to ${address}`);
    }
  } catch (error) {
    if ((editing ?? createId) === currentEditor) {
      status(testStatus, '');
      showEmailToast(error.message, true);
    }
  } finally {
    submit.disabled = false;
  }
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (find('email-fields').disabled) return;
  const canceling = event.submitter === cancelSchedule;
  const action = canceling ? 'draft' : event.submitter?.value || 'draft';
  if (action === 'draft' && (canceling ? cancelSchedule.hidden : saveDraft.disabled)) return;
  const values = new FormData(form);
  const email = Object.fromEntries(fieldNames.map((name) => [name, values.get(name)]));
  email.tags = tagPicker.values();
  if (editing) {
    email.id = editing.id;
    email.revision = editing.revision;
  }
  const scheduledAt = new Date(fields.scheduledAt.value);
  if (action === 'schedule' && !(scheduledAt.getTime() > Date.now())) {
    status(find('schedule-status'), 'Choose a future send date and time.', true);
    fields.scheduledAt.focus();
    return;
  }
  if (action === 'schedule') {
    status(find('schedule-status'), '');
    scheduleModal.close();
  }
  email.scheduledAt = action !== 'send' && !Number.isNaN(scheduledAt.getTime())
    ? scheduledAt.toISOString()
    : null;
  let sendRecipientCount = null;
  if (action === 'send') {
    let count;
    try {
      ({ count } = await request({
        action: 'count',
        email: { recipientMode: email.recipientMode, addresses: email.addresses, tags: email.tags },
      }));
    } catch (error) {
      showEmailToast(error.message, true);
      return;
    }
    sendRecipientCount = count;
    const recipientLabel = `${count.toLocaleString()} ${count === 1 ? 'recipient' : 'recipients'}`;
    if (!await confirmAdminAction(`Send “${email.name}” email to ${recipientLabel}?`, {
      title: 'Send Email',
      confirmLabel: 'Send',
    })) return;
  } else if (action === 'schedule') {
    if (!await confirmAdminAction(`Schedule “${email.name}” email for ${formatDate(email.scheduledAt)}?`, {
      title: 'Schedule Email',
      confirmLabel: 'Schedule',
    })) return;
  } else if (editing?.status === 'Scheduled') {
    if (!await confirmAdminAction('Cancel the scheduled send and save as a draft?', {
      title: 'Cancel Scheduled Send',
      confirmLabel: 'Save As Draft',
    })) return;
  }

  const sendButtons = [saveDraft, cancelSchedule, laterToggle, find('send-now'), find('schedule-later'), testToggle];
  sendButtons.forEach((element) => { element.disabled = true; });
  find('email-fields').disabled = true;
  fields.name.readOnly = true;
  find('new-email').disabled = true;
  clearTimeout(emailToastTimer);
  emailToast.hidden = true;
  status(editorStatus, action === 'send' ? 'Sending…' : 'Saving…');
  try {
    const result = await request({ action, email, createId });
    state.emails = [result.email, ...state.emails.filter((record) => record.id !== result.email.id)];
    renderEmails();
    if (action === 'draft') {
      editing = result.email;
      cancelSchedule.hidden = editing.deliveryStarted || editing.status !== 'Scheduled';
      find('send-actions').hidden = Boolean(editing.deliveryStarted) || editing.status === 'Scheduled';
      createId = null;
      fields.name.value = editing.name;
      savedDraftFields = draftFields();
      updateEditorHeading();
      status(editorStatus, '');
      showEmailToast('Draft saved');
      return;
    }
    setEditorOpen(false);
    const sentLabel = sendRecipientCount == null ? ''
      : `${sendRecipientCount.toLocaleString()} ${sendRecipientCount === 1 ? 'recipient' : 'recipients'}`;
    showEmailToast(action === 'send' && result.email.status === 'Sent'
      ? `“${email.name}” email sent to ${sentLabel}.`
      : result.message || result.email.deliveryNote || (result.email.status === 'Sent'
        ? 'Email accepted for delivery.'
        : 'Email scheduled.'));
  } catch (error) {
    showEmailToast(error.message, true);
  } finally {
    sendButtons.forEach((element) => { element.disabled = false; });
    find('email-fields').disabled = false;
    fields.name.readOnly = false;
    updateSaveDraft();
    find('new-email').disabled = false;
    if (editor.hidden) listTitle.focus();
  }
});

attachDevelopmentSync(page, loadEmails);

loadEmails().then(() => {
  status(pageStatus, '');
  const url = new URL(window.location.href);
  const action = url.searchParams.get('action');
  if (action !== 'create') return;
  openEditor();
  url.searchParams.delete('action');
  window.history.replaceState({}, '', url);
}).catch((error) => {
  status(pageStatus, error.message, true);
});
