// Project cards + the pointer/touch glow (borrowed from direction C).
import { h, icon } from '../shared/dom.js';
import { t, loc } from '../shared/i18n.js';
import { assetUrl, pageUrl, PREVIEW } from './data.js';
import { onScrollFrame, tracePath } from './motion.js';

export function categoryLabel(doc, id) {
  return loc(doc.categories?.find((c) => c.id === id)?.label) || '';
}

export function projectUrl(p) {
  return pageUrl(`./project.html?id=${encodeURIComponent(p.id)}`);
}

/** Media box: the image if there is one, otherwise a designed cover (see cover()). */
export function mediaBox(asset, alt, { cls = 'card__media', eager = false, sizes, seed = '', label = '' } = {}) {
  return h(`div.${cls}`, asset
    ? h('img', { src: assetUrl(asset), alt: loc(alt), loading: eager ? 'eager' : 'lazy', decoding: 'async', sizes })
    : cover(seed, label));
}

/**
 * Cover for a project that has no image yet: a telemetry trace drawn from the project id (so each project gets its
 * own, and it never changes) over the faint grid, with the category. Decorative: the card already has the title.
 * In preview a small tag reminds the owner that an image can be added.
 */
function cover(seed, label) {
  let n = 7; for (const ch of String(seed)) n = (n * 31 + ch.charCodeAt(0)) % 9973;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 1600 1000'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = `<path class="cover__trace cover__trace--b" d="${tracePath(n + 3, 640, 70, 60)}"/><path class="cover__trace" d="${tracePath(n, 430, 110, 60)}"/>`;
  return h('div.cover', { 'aria-hidden': 'true' }, svg,
    label && h('span.cover__label.mono', label),
    PREVIEW && h('span.cover__tag.mono', t('media.placeholder')));
}

/** headingLevel: 2 where the card follows the page's h1 directly (projects page), else 3. */
export function projectCard(doc, p, index, { headingLevel = 3 } = {}) {
  const status = p.status !== 'published' ? h('span.badge.badge--draft', p.status) : null;
  return h('a.card', { href: projectUrl(p), dataset: { id: p.id } },
    h('div.card__in',
      mediaBox(p.hero?.asset, p.hero?.alt, { seed: p.id, label: categoryLabel(doc, p.primaryCategory) }),
      h('div.card__meta.mono',
        index != null && h('span.card__s', `S${index + 1}`),
        h('span', [categoryLabel(doc, p.primaryCategory), loc(p.period)].filter(Boolean).join(' · ')),
        loc(p.statusNote) && h('span', `· ${loc(p.statusNote)}`),
        status),
      h(`h${headingLevel}.card__t`, loc(p.title)),
      loc(p.cardText) && h('p.card__d', loc(p.cardText)),
      h('span.card__go.mono', t('card.view'), icon('arrow')),
    ));
}

const canHover = () => matchMedia('(hover: hover) and (pointer: fine)').matches;

/**
 * Glow behaviour for all cards under `root`:
 * - mouse: the glow follows the pointer;
 * - touch: the glow shows on tap, and on the card closest to the centre of the screen while scrolling.
 *   `axis` = 'x' for the horizontal pinned track, 'y' for normal grids.
 */
export function initGlow(root, { axis = 'y' } = {}) {
  const cards = () => [...root.querySelectorAll('.card')];
  root.addEventListener('pointermove', (e) => {
    const card = e.target.closest('.card');
    if (!card || e.pointerType !== 'mouse') return;
    const r = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${e.clientX - r.left}px`);
    card.style.setProperty('--my', `${e.clientY - r.top}px`);
  });
  root.addEventListener('pointerdown', (e) => {
    const card = e.target.closest('.card');
    if (!card || e.pointerType === 'mouse') return;
    const r = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${e.clientX - r.left}px`);
    card.style.setProperty('--my', `${e.clientY - r.top}px`);
    setActive(cards(), card);
  });
  if (canHover()) return;
  let last = null;
  onScrollFrame(() => {
    const list = cards();
    if (!list.length) return;
    const cx = innerWidth / 2; const cy = innerHeight / 2;
    let best = null; let bestD = Infinity;
    for (const c of list) {
      const r = c.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) continue;
      const d = axis === 'x' ? Math.abs(r.left + r.width / 2 - cx) : Math.abs(r.top + r.height / 2 - cy);
      const limit = axis === 'x' ? r.width * 0.5 : r.height * 0.5;
      if (d < bestD && d < limit) { best = c; bestD = d; }
    }
    if (best !== last) { setActive(list, best); last = best; }
  });
}

function setActive(list, card) {
  for (const c of list) c.classList.toggle('is-active', c === card);
  if (card && !card.style.getPropertyValue('--mx')) { card.style.setProperty('--mx', '50%'); card.style.setProperty('--my', '40%'); }
}
