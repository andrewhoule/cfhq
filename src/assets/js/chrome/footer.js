(() => {
  const el = document.querySelector('.current-year');
  if (!el) return;

  const currentYear = new Date().getFullYear();
  el.innerText = currentYear;
})();
