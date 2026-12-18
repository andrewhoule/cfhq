(() => {
  const activeModifier = '--active';
  const selector = 'accordion';

  const triggers = document.querySelectorAll(`.${selector}__heading`);
  if (!triggers.length) return;


  function collapse(accordion, heading, details) {    
    accordion.classList.remove(`${selector}${activeModifier}`);
    details.setAttribute('aria-hidden', true);
    details.setAttribute('hidden', '');
    heading.setAttribute('aria-expanded', false);
  }

  function expand(accordion, heading, details) {
    accordion.classList.add(`${selector}${activeModifier}`);
    details.setAttribute('aria-hidden', false);
    details.removeAttribute('hidden');
    heading.setAttribute('aria-expanded', true);
  }

  function onClick() {
    const accordion = this.parentNode;
    if (!accordion || !accordion?.classList.contains(selector)) return;

    const heading = accordion.querySelector(`.${selector}__heading`);
    const details = accordion.querySelector(`.${selector}__details`);
    
    accordion.classList.contains(`${selector}${activeModifier}`)
      ? collapse(accordion, heading, details)
      : expand(accordion, heading, details);
  }

  triggers.forEach((trigger) => {
    trigger.addEventListener('click', onClick);
  })
})();