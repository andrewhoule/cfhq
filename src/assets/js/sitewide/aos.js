(() => {
  const revealAosElements = () => {
    document.documentElement.classList.add('aos-disabled');
    document.querySelectorAll('[data-aos]').forEach((element) => {
      element.classList.add('aos-animate');
    });
  };

  const isLocalServer = (
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1' ||
    window.location.port
  );

  if (!window.AOS || isLocalServer) {
    revealAosElements();
    return;
  }

  const initAos = () => {
    try {
      AOS.init({
        once: true
      });
      requestAnimationFrame(() => AOS.refreshHard());
    } catch (error) {
      revealAosElements();
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAos, { once: true });
  } else {
    initAos();
  }
})();
