// Image gallery + accessible lightbox (native <dialog>, keyboard, swipe, captions, counter).
import { h, icon } from '../shared/dom.js';
import { t, loc } from '../shared/i18n.js';
import { assetUrl } from './data.js';

export function renderGallery(items) {
  const list = items.filter((g) => g?.asset);
  if (!list.length) return null;
  const lb = lightbox(list);
  return h('div.gallery', list.map((g, i) => h('figure.gallery__item', { class: `kind-${g.kind || 'photo'}` },
    h('button.gallery__btn', { type: 'button', onclick: () => lb.open(i), 'aria-label': `${loc(g.alt)} — ${t('lightbox.count', { n: i + 1, total: list.length })}` },
      h('img', { src: assetUrl(g.asset), alt: loc(g.alt), loading: 'lazy', decoding: 'async' })),
    loc(g.caption) && h('figcaption', loc(g.caption)))), lb.el);
}

function lightbox(list) {
  let i = 0;
  const img = h('img.lb__img', { alt: '' });
  const cap = h('p.lb__cap');
  const count = h('span.lb__count.mono');
  const prev = h('button.sq.lb__prev', { type: 'button', 'aria-label': t('lightbox.prev') }, icon('prev'));
  const next = h('button.sq.lb__next', { type: 'button', 'aria-label': t('lightbox.next') }, icon('next'));
  const close = h('button.sq.lb__close', { type: 'button', 'aria-label': t('lightbox.close') }, icon('close'));
  const el = h('dialog.lb', { 'aria-label': t('project.gallery') },
    h('div.lb__top', count, close),
    h('div.lb__stage', { dir: 'ltr' }, prev, h('figure.lb__fig', img, cap), next));

  const show = (k) => {
    i = (k + list.length) % list.length;
    const g = list[i];
    img.src = assetUrl(g.asset); img.alt = loc(g.alt);
    cap.textContent = loc(g.caption) || '';
    cap.hidden = !loc(g.caption);
    count.textContent = t('lightbox.count', { n: i + 1, total: list.length });
    prev.hidden = next.hidden = list.length < 2;
    [i + 1, i - 1].forEach((j) => { const n = list[(j + list.length) % list.length]; if (n) new Image().src = assetUrl(n.asset); });
  };
  prev.onclick = () => show(i - 1);
  next.onclick = () => show(i + 1);
  close.onclick = () => el.close();
  el.addEventListener('click', (e) => { if (e.target === el || e.target.classList.contains('lb__stage')) el.close(); });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') show(i + 1);
    if (e.key === 'ArrowLeft') show(i - 1);
  });
  let x0 = null;
  el.addEventListener('pointerdown', (e) => { if (e.pointerType !== 'mouse') x0 = e.clientX; });
  el.addEventListener('pointerup', (e) => {
    if (x0 == null) return;
    const dx = e.clientX - x0; x0 = null;
    if (Math.abs(dx) > 50) show(i + (dx < 0 ? 1 : -1));
  });
  el.addEventListener('close', () => { document.documentElement.style.overflow = ''; });
  return {
    el,
    open(k) { show(k); el.showModal(); document.documentElement.style.overflow = 'hidden'; close.focus(); },
  };
}
