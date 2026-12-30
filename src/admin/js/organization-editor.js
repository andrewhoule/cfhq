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

  let colorOnly = false;

  function expand(open) {
    palette.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }

  function refresh() {
    if (!color.validity.valid) return;
    const hex = '#' + color.value.toLowerCase();
    toggle.style.backgroundColor = hex;
    toggle.title = hex;
    for (const preset of presets) {
      preset.setAttribute('aria-pressed', String(preset.dataset.color === hex));
    }
  }

  function close() {
    expand(false);
    toggle.focus();
  }

  for (const preset of presets) {
    preset.style.backgroundColor = preset.dataset.color;
    preset.addEventListener('click', () => {
      color.value = preset.dataset.color.slice(1);
      refresh();
      if (!colorOnly) close();
    });
  }
  toggle.addEventListener('click', () => expand(palette.hidden));
  color.addEventListener('input', refresh);
  color.addEventListener('paste', event => {
    const hex = event.clipboardData.getData('text').trim();
    if (!/^#?[0-9a-f]{6}$/i.test(hex)) return;
    event.preventDefault();
    color.value = hex.slice(-6);
    refresh();
  });
  color.addEventListener('invalid', () => expand(true));
  form.addEventListener('formdata', event => {
    event.formData.set('color', '#' + color.value.toLowerCase());
  });
  form.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !colorOnly && !palette.hidden) {
      event.preventDefault();
      close();
    }
  });

  return (standalone) => {
    colorOnly = standalone;
    expand(colorOnly);
    refresh();
  };
}

export function initOrganizationEditor(dialog, onSaved, onCancel) {
  const form = dialog.querySelector('form');
  const resetColor = initOrganizationColor(form);
  const cancel = form.querySelector('[data-cancel-organization]');
  const save = form.querySelector('[type="submit"]');
  const error = form.querySelector('[role="alert"]');
  const fields = form.querySelector('[data-organization-fields]');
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
        method: fields.disabled ? 'PATCH' : id ? 'PUT' : 'POST',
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

  return (organization = {}, { colorOnly = false } = {}) => {
    id = organization.id;
    fields.hidden = fields.disabled = colorOnly;
    save.textContent = colorOnly ? 'Save Color' : 'Save Organization';
    dialog.querySelector('h2').textContent = colorOnly ? organization.name : id ? 'Edit Organization' : 'Create Organization';
    error.textContent = '';
    for (const field of ['name', 'website', 'address']) {
      form.elements[field].value = organization[field] || '';
    }
    form.elements.color.value = organization.color?.slice(1) || form.elements.color.defaultValue;
    resetColor(colorOnly);
    dialog.showModal();
    if (colorOnly) form.elements.color.select();
    else form.elements.name.focus();
  };
}
