export function createPreviewUrl(html) {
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
  return URL.createObjectURL(preview);
}

export function openEmailPreview(html) {
  const url = createPreviewUrl(html);
  window.open(url, '_blank', 'noopener,noreferrer');
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export function setDisclosure(button, panel, isOpen) {
  button.setAttribute('aria-expanded', String(isOpen));
  panel.hidden = !isOpen;
}

export function bindTestToggle(button, form) {
  button.addEventListener('click', () => {
    setDisclosure(button, form, form.hidden);
    if (!form.hidden) form.elements.testAddress.focus();
  });
}
