// Before / after comparison slider. Always left-to-right (an LTR island, even on a future Arabic page).
// Accessible: the divider is a real range input (keyboard, screen readers); pointer drag anywhere on the image.
import { h } from '../shared/dom.js';
import { t, loc } from '../shared/i18n.js';
import { assetUrl } from './data.js';

export function renderComparison(c, doc) {
  if (!c?.before || !c?.after) return null;
  const meta = doc?.assets?.[c.before] || {};
  const ratio = meta.width && meta.height ? `${meta.width} / ${meta.height}` : '16 / 9';
  const range = h('input.cmp__range', { type: 'range', min: 0, max: 100, step: 0.5, value: 50, 'aria-label': t('compare.slider'),
    'aria-valuetext': '' });
  const after = h('img.cmp__img.cmp__after', { src: assetUrl(c.after), alt: '', loading: 'lazy', decoding: 'async', draggable: false });
  const stage = h('div.cmp__stage', { style: { aspectRatio: ratio } },
    h('img.cmp__img', { src: assetUrl(c.before), alt: loc(c.alt), loading: 'lazy', decoding: 'async', draggable: false }),
    after,
    h('span.cmp__tag.cmp__tag--b.mono', { 'aria-hidden': 'true' }, loc(c.labelBefore) || t('compare.before')),
    h('span.cmp__tag.cmp__tag--a.mono', { 'aria-hidden': 'true' }, loc(c.labelAfter) || t('compare.after')),
    h('span.cmp__line', { 'aria-hidden': 'true' }, h('span.cmp__knob')),
    range);
  const set = (v) => {
    const x = Math.max(0, Math.min(100, Number(v)));
    stage.style.setProperty('--x', `${x}%`);
    range.value = String(x);
    range.setAttribute('aria-valuetext', t('compare.value', { before: loc(c.labelBefore) || t('compare.before'), after: loc(c.labelAfter) || t('compare.after'), n: Math.round(x) }));
  };
  range.addEventListener('input', () => set(range.value));
  // pointer drag on the whole image (range alone is a thin target on phones)
  let dragging = false;
  const fromEvent = (e) => { const r = stage.getBoundingClientRect(); set(((e.clientX - r.left) / r.width) * 100); };
  stage.addEventListener('pointerdown', (e) => { if (e.button !== 0) return; dragging = true; stage.setPointerCapture(e.pointerId); fromEvent(e); stage.classList.add('is-drag'); });
  stage.addEventListener('pointermove', (e) => { if (dragging) fromEvent(e); });
  const end = () => { dragging = false; stage.classList.remove('is-drag'); };
  stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
  set(50);
  return h('figure.cmp', { dir: 'ltr', dataset: { ltrIsland: '' } }, stage, loc(c.caption) && h('figcaption', { dir: 'auto' }, loc(c.caption)));
}
