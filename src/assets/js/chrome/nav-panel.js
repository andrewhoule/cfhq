(() => {
  const activeModifier = '--active';
  const navPanelSelector = 'nav-panel';
  const hamburgerSelector = 'hamburger';
  const noScrollClass = 'no-scroll';

  const body = document.querySelector('body');
  const navPanel = document.querySelector(`.${navPanelSelector}`);
  const hamburger = document.querySelector(`.${hamburgerSelector}`);

  function openPanel() {
    body.classList.add(noScrollClass);
    navPanel.classList.add(`${navPanelSelector}${activeModifier}`);
    hamburger.classList.add(`${hamburgerSelector}${activeModifier}`);
  }

  function closePanel() {
    body.classList.remove(noScrollClass);
    navPanel.classList.remove(`${navPanelSelector}${activeModifier}`);
    hamburger.classList.remove(`${hamburgerSelector}${activeModifier}`);
  }

  function onClick() {
    if (!navPanel || !hamburger) return;
    (hamburger.classList.contains(`${hamburgerSelector}${activeModifier}`))
      ? closePanel()
      : openPanel();
  }

  function onKeydown(event) {
    if (event.key !== 'Escape') return;
    if (!navPanel || !hamburger) return;
    if (!hamburger.classList.contains(`${hamburgerSelector}${activeModifier}`)) return;
    closePanel();
  }

  if (hamburger) {
    hamburger.addEventListener('click', onClick);
    document.addEventListener('keydown', onKeydown);
  }
})();
