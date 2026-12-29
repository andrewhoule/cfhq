import { duration } from './duration.js';
import { renderProjectLabel } from './project-label.js';

const percent = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });

export function renderTimeChart(figure, rows, total) {
  const segments = figure.querySelector('[data-segments]');
  const info = figure.querySelector('[data-slice-info]');
  info.hidden = true;
  segments.replaceChildren();

  let active;
  let offset = 0;
  const projects = rows.filter(row => row.milliseconds > 0).sort((a, b) => b.milliseconds - a.milliseconds);
  for (const row of projects) {
    const name = row.name ?? 'No Project';
    const color = row.color || '#64748b';
    const fraction = row.milliseconds / total;
    const share = fraction < 0.0005 ? '<0.1%' : percent.format(fraction);
    const time = duration(row.milliseconds);

    // Normalize the circumference so each dash is the project's share of the total.
    const slice = document.createElementNS(segments.namespaceURI, 'circle');
    slice.setAttribute('cx', 120);
    slice.setAttribute('cy', 120);
    slice.setAttribute('r', 98);
    slice.setAttribute('pathLength', 1);
    slice.setAttribute('stroke', color);
    const gap = projects.length > 1 ? Math.min(0.002, fraction / 5) : 0;
    slice.setAttribute('stroke-dasharray', (fraction - gap) + ' 1');
    slice.setAttribute('transform', 'rotate(' + (offset * 360 - 90) + ' 120 120)');
    slice.setAttribute('tabindex', 0);
    slice.setAttribute('role', 'img');
    slice.setAttribute('aria-label', name + ', ' + time + ', ' + share);
    slice.setAttribute('class', 'cursor-pointer focus-visible:outline-none');
    const upper = Math.cos((offset + fraction / 2) * 2 * Math.PI) > 0;
    offset += fraction;
    segments.append(slice);

    function show() {
      if (active && active !== hide) active();
      active = hide;
      renderProjectLabel(info.querySelector('[data-slice-name]'), name, color);
      info.querySelector('[data-slice-time]').textContent = time + ' · ' + share;
      info.classList.toggle('bottom-0', upper);
      info.classList.toggle('top-0', !upper);
      info.hidden = false;
      slice.setAttribute('stroke-width', 38);
    }

    function hide() {
      if (active !== hide) return;
      active = undefined;
      info.hidden = true;
      slice.removeAttribute('stroke-width');
    }

    slice.addEventListener('pointerenter', show);
    slice.addEventListener('pointerleave', hide);
    slice.addEventListener('focus', show);
    slice.addEventListener('blur', hide);
    slice.addEventListener('click', () => {
      slice.focus({ preventScroll: true });
      show();
    });
    slice.addEventListener('keydown', event => {
      if (event.key === 'Escape') hide();
    });
  }
}
