export async function requestOrganizations(query = '', options) {
  const response = await fetch('/.netlify/functions/organizations' + query, options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Unable to load organizations.');
  return data;
}

function initOrganizationColor(form) {
  const toggle = form.querySelector('#organization-color-toggle');
  const palette = form.querySelector('#organization-palette');
  const color = form.elements.namedItem('color');
  const presets = palette.querySelectorAll('[data-color]');

  function expand(open) {
    palette.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }

  function refresh() {
    toggle.style.backgroundColor = color.value;
    toggle.title = color.value;
    for (const preset of presets) {
      preset.setAttribute('aria-pressed', String(preset.dataset.color === color.value));
    }
  }

  function close() {
    expand(false);
    toggle.focus();
  }

  for (const preset of presets) {
    preset.style.backgroundColor = preset.dataset.color;
    preset.addEventListener('click', () => {
      color.value = preset.dataset.color;
      refresh();
      close();
    });
  }
  toggle.addEventListener('click', () => expand(palette.hidden));
  color.addEventListener('input', refresh);
  color.addEventListener('change', () => {
    refresh();
    close();
  });
  form.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !palette.hidden) {
      event.preventDefault();
      close();
    }
  });

  return () => {
    expand(false);
    refresh();
  };
}

export function initOrganizationEditor(dialog, onSaved, onCancel) {
  const form = dialog.querySelector('form');
  const resetColor = initOrganizationColor(form);
  const cancel = form.querySelector('[data-cancel-organization]');
  const save = form.querySelector('[type="submit"]');
  const error = form.querySelector('[role="alert"]');
  let id;

  function dismiss() {
    if (save.disabled) return;
    dialog.close();
    onCancel?.();
  }

  cancel.addEventListener('click', dismiss);
  dialog.addEventListener('cancel', event => {
    event.preventDefault();
    dismiss();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (save.disabled) return;
    save.disabled = cancel.disabled = true;
    error.textContent = '';
    let data;
    try {
      data = await requestOrganizations('', {
        method: id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...Object.fromEntries(new FormData(form)), id }),
      });
    } catch (cause) {
      error.textContent = cause.message;
      return;
    } finally {
      save.disabled = cancel.disabled = false;
    }
    dialog.close();
    onSaved(data.organization);
  });

  return (organization = {}) => {
    id = organization.id;
    dialog.querySelector('h2').textContent = id ? 'Edit Organization' : 'Add Organization';
    error.textContent = '';
    for (const field of ['name', 'website', 'address']) {
      form.elements[field].value = organization[field] || '';
    }
    form.elements.color.value = organization.color || form.elements.color.defaultValue;
    resetColor();
    dialog.showModal();
    form.elements.name.focus();
  };
}
