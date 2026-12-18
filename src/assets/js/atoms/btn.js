(() => {
  const btns = document.querySelectorAll('.btn');

  function addIcon(btn) {
    const el = document.createElement('span');
    el.classList.add('btn__forward');
    btn.append(el);
  }

  function addLines(btn) {
    const topLeft = document.createElement('span');
    topLeft.classList.add('btn__corner');
    topLeft.classList.add('btn__corner--top-left');
    btn.prepend(topLeft);

    const topRight = document.createElement('span');
    topRight.classList.add('btn__corner');
    topRight.classList.add('btn__corner--top-right');
    btn.prepend(topRight);

    const bottomLeft = document.createElement('span');
    bottomLeft.classList.add('btn__corner');
    bottomLeft.classList.add('btn__corner--bottom-left');
    btn.prepend(bottomLeft);

    const bottomRight = document.createElement('span');
    bottomRight.classList.add('btn__corner');
    bottomRight.classList.add('btn__corner--bottom-right');
    btn.prepend(bottomRight);
  }

  if (btns) {
    btns.forEach((btn) => {
      if (btn.classList.contains('btn--forward')) {
        addIcon(btn);
      }

      if (btn.classList.contains('btn--pill')) {
        addLines(btn);
      }
    })
  }
})();