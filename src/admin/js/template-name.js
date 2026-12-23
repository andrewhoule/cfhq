export function initTemplateName(page) {
  return initEditableHeading(page.querySelector('[data-template-heading]'));
}

export function initEditableHeading(heading) {
  const input = heading.querySelector('input');
  const updateHeading = () => heading.setAttribute('aria-label', input.value.trim() || input.placeholder);

  input.addEventListener('input', updateHeading);
  heading.querySelector('button').addEventListener('click', () => {
    input.focus();
    input.select();
  });

  return {
    input,
    setName(name) {
      input.value = name;
      updateHeading();
    },
  };
}
