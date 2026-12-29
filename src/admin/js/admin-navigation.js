// Modal and editor actions remove their query string after opening.
const nav = document.querySelector('[data-admin-layout-nav]');
const pageLink = nav?.querySelector('a[aria-current="page"]');

export function setSidebarAction(action) {
  if (!pageLink) return;
  const link = action && nav.querySelector(`a[href="${pageLink.getAttribute('href')}?action=${action}"]`);
  nav.querySelector('[aria-current="page"]')?.removeAttribute('aria-current');
  (link || pageLink).setAttribute('aria-current', 'page');
}
