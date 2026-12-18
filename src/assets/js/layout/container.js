(() => {
  // Wrap everything in .container__inner

  const containers = document.querySelectorAll('.container');
  if (!containers.length) return;

  // Deal with the container waves

  function handleTopWavePadding(container) {
    const prev = container.previousElementSibling;
    if (!prev) return;
    prev.style.setProperty('--container__padding-bottom--override', 'calc(var(--container__padding-bottom) * 1.25)');
  }

  function handleBottomWavePadding(container) {
    const next = container.nextElementSibling;
    if (!next) return;
    next.style.setProperty('--container__padding-top--override', 'calc(var(--container__padding-top) * 1.25)');
  }
  
  const topWaveContainers = document.querySelectorAll('.container--top-wave');
  if (topWaveContainers.length) {
    topWaveContainers.forEach((container) => {
      handleTopWavePadding(container);
    })
  }
  
  const bottomWaveContainers = document.querySelectorAll('.container--bottom-wave');
  if (bottomWaveContainers.length) {
    bottomWaveContainers.forEach((container) => {
      handleBottomWavePadding(container);
    })
  }

  function sectionHeaderSpacing() {
    containers.forEach((container, index) => {
      if (!container.querySelector('.section-header')) return;

      const themeClass = [...container.classList].find(c => c.startsWith('container--theme-'));
      const nextContainer = containers[index + 1];
      if (!nextContainer) return;
      const nextThemeClass = [...nextContainer.classList].find(c =>
        c.startsWith('container--theme-')
      );

      if (themeClass === nextThemeClass) {
        container.style.setProperty('--container__padding-bottom', 'var(--gap--lg)');
      }
    });
  }

  function btnGroupSpacing() {
    containers.forEach((container, index) => {
      if (!container.querySelector('.btn-group')) return;

      const themeClass = [...container.classList].find(c => c.startsWith('container--theme-'));
      const prevContainer = containers[index - 1];
      if (!prevContainer) return;
      const prevThemeClass = [...prevContainer.classList].find(c =>
        c.startsWith('container--theme-')
      );
      
      if (themeClass === prevThemeClass) {
        prevContainer.style.setProperty('--container__padding-bottom', 'var(--gap--lg)');
      }
    });
  }

  btnGroupSpacing();
  sectionHeaderSpacing();
})();