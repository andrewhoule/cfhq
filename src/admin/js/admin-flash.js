export function createAdminFlash(scope) {
  const toast = scope?.querySelector('[data-admin-flash]') || document.querySelector('[data-admin-flash]');
  const toastMessage = toast.querySelector('[data-admin-flash-message]');
  const toastIcon = toast.querySelector('[data-admin-flash-icon]');

  let toastTimer;

  const hide = () => {
    clearTimeout(toastTimer);
    toast.hidden = true;
    toastMessage.textContent = '';
  };
  toast.querySelector('[data-admin-flash-dismiss]').addEventListener('click', hide);

  const show = (message, isError = false, { persistent = false } = {}) => {
    clearTimeout(toastTimer);
    toast.classList.toggle('border-green-300', !isError);
    toast.classList.toggle('bg-green-50', !isError);
    toast.classList.toggle('text-green-900', !isError);
    toast.classList.toggle('border-red-300', isError);
    toast.classList.toggle('bg-red-50', isError);
    toast.classList.toggle('text-red-900', isError);
    toastIcon.classList.toggle('text-green-700', !isError);
    toastIcon.classList.toggle('text-red-700', isError);
    toastIcon.innerHTML = isError
      ? '<circle cx="12" cy="12" r="9"/><path d="M12 8v5m0 3h.01"/>'
      : '<circle cx="12" cy="12" r="9"/><path d="m8.5 12 2.5 2.5 4.5-5"/>';
    toast.setAttribute('role', isError ? 'alert' : 'status');
    toastMessage.textContent = message;
    toast.hidden = false;
    if (!persistent) toastTimer = setTimeout(hide, 5000);
  };

  return { show, hide };
}
