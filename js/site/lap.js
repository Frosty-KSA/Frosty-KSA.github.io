// Pinned "lap" of featured projects: the section pins and vertical scroll drives the cards sideways.
// Kept quick (1 px of scroll ≈ 1 px of travel), with a progress bar, clickable ticks, a counter and a skip button.
// Reduced motion / too little content → a normal vertical grid (lap--static).
import { h, icon } from '../shared/dom.js';
import { t } from '../shared/i18n.js';
import { projectCard, initGlow } from './cards.js';
import { pageUrl } from './data.js';
import { onScrollFrame, reduceMotion } from './motion.js';
import { stackTitle } from './sections.js';

export function renderLap(doc, sec, projects) {
  const n = projects.length;
  const cards = projects.map((p, i) => projectCard(doc, p, i));
  const fill = h('span.lap__fill');
  const ticks = projects.map((p, i) => h('button.lap__tick', { type: 'button', 'aria-label': t('lap.progress', { n: i + 1, total: n }), dataset: { i } }));
  const count = h('span.lap__count', { 'aria-live': 'polite' });
  const skip = h('button.lap__skip.mono', { type: 'button' }, t('lap.skip'), ' ', icon('down'));
  const track = h('div.lap__track',
    cards,
    h('div.lap__end', h('a.pill.pill--ghost', { href: pageUrl('./projects.html') }, t('lap.allProjects'), icon('arrow'))));
  const el = h('section.lap', { id: sec.id, 'aria-labelledby': `${sec.id}-h` },
    h('div.lap__sticky',
      h('div.lap__head.wrap', stackTitle(sec.title, `${sec.id}-h`)),
      track,
      h('div.lap__ui.mono', count, h('div.lap__bar', fill, h('div.lap__ticks', ticks)), skip)));

  const setCount = (i) => { count.replaceChildren(...fmtCount(i, n)); };
  setCount(1);

  // Wire behaviour after insertion into the page.
  el.init = () => {
    initGlow(el, { axis: 'x' });
    let distance = 0;
    const isStatic = () => el.classList.contains('lap--static');
    const measure = () => {
      el.classList.remove('lap--static');
      el.style.height = '';
      distance = Math.max(0, track.scrollWidth - track.clientWidth);
      if (reduceMotion() || n < 2 || distance < 40) { el.classList.add('lap--static'); return; }
      el.style.height = `${innerHeight + distance}px`;
    };
    measure();
    addEventListener('resize', debounce(measure, 150));
    el.querySelectorAll('img').forEach((img) => img.addEventListener('load', debounce(measure, 100), { once: true }));
    matchMedia('(prefers-reduced-motion: reduce)').addEventListener?.('change', measure);

    // Scroll progress (0–1) at which card i sits in the middle of the screen.
    const progressFor = (i) => {
      if (!distance) return 0;
      const c = cards[i];
      const offset = c.offsetLeft + c.offsetWidth / 2 - track.clientWidth / 2;
      return Math.min(1, Math.max(0, offset / distance));
    };
    const scrollToProgress = (k) => {
      const top = el.getBoundingClientRect().top + scrollY;
      scrollTo({ top: top + distance * k, behavior: reduceMotion() ? 'auto' : 'smooth' });
    };
    ticks.forEach((b, i) => b.addEventListener('click', () => scrollToProgress(progressFor(i))));
    skip.addEventListener('click', () => {
      const next = el.nextElementSibling;
      const top = el.getBoundingClientRect().top + scrollY + el.offsetHeight;
      scrollTo({ top, behavior: reduceMotion() ? 'auto' : 'smooth' });
      next?.querySelector('h2, a, button')?.focus?.({ preventScroll: true });
    });
    // Keyboard users: tabbing to an off-screen card scrolls the page so the card slides into view.
    cards.forEach((c, i) => c.addEventListener('focus', () => { if (!isStatic()) scrollToProgress(progressFor(i)); }));

    let lastIdx = -1;
    onScrollFrame(() => {
      if (isStatic()) { track.style.transform = ''; return; }
      const r = el.getBoundingClientRect();
      const k = distance ? Math.min(1, Math.max(0, -r.top / distance)) : 0;
      track.style.transform = `translate3d(${(-k * distance).toFixed(1)}px,0,0)`;
      fill.style.width = `${(k * 100).toFixed(2)}%`;
      // current project = the card nearest the middle of the screen
      let idx = 0; let best = Infinity;
      cards.forEach((c, i) => { const d = Math.abs(progressFor(i) - k); if (d < best) { best = d; idx = i; } });
      if (idx !== lastIdx) {
        lastIdx = idx; setCount(idx + 1);
        ticks.forEach((tk, i) => tk.classList.toggle('is-done', i <= idx));
      }
    });
  };
  return el;
}

function fmtCount(i, total) {
  // "Project {n} / {total}" with the current number highlighted.
  const parts = t('lap.progress', { n: '\u0000', total }).split('\u0000');
  return parts.length === 2 ? [parts[0], h('b', String(i).padStart(2, '0')), parts[1]] : [t('lap.progress', { n: i, total })];
}

function debounce(fn, ms) { let id; return (...a) => { clearTimeout(id); id = setTimeout(() => fn(...a), ms); }; }
