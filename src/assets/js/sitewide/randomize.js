(() => {
  const containers = document.querySelectorAll('[data-randomize]');
  if (!containers.length) return;

  containers.forEach((container) => {
    const items = Array.from(container.querySelectorAll(':scope > *'));
    if (items.length === 0) return;;
  
    const randomIndex = Math.floor(Math.random() * items.length);
    items[randomIndex].removeAttribute('hidden');
  })
})();