// Home page entry: renders the owner's sections in their chosen order, then starts the motion.
import { boot, setTitle } from './boot.js';
import { h } from '../shared/dom.js';
import { t, loc } from '../shared/i18n.js';
import { isVisible } from './data.js';
import { filterValid, validateProject } from '../shared/validate.js';
import * as S from './sections.js';
import { renderLap } from './lap.js';
import { initReveal, initCountUp, onScrollFrame, reduceMotion } from './motion.js';

const RENDER = {
  hero: S.heroSection, marquee: S.marqueeSection, about: S.aboutSection, timeline: S.timelineSection,
  awards: S.awardsSection, skills: S.skillsSection, certificates: S.certificatesSection,
  contact: S.contactSection, custom: S.customSection,
};

boot((doc) => {
  setTitle(loc(doc.settings.name), loc(doc.settings.eyebrow));
  const main = document.getElementById('main');
  const projects = filterValid(doc.projects, (p, i, c) => validateProject(p, i, c, doc)).filter(isVisible);
  const featured = projects.filter((p) => p.featured);
  const els = [];
  for (const sec of doc.home.sections || []) {
    if (sec.visible === false) continue;
    try {
      const el = sec.type === 'featured' ? (featured.length ? renderLap(doc, sec, featured) : null) : RENDER[sec.type]?.(doc, sec);
      if (el) els.push(el);
    } catch (e) { console.error(`Section "${sec.id}" skipped:`, e); }
  }
  main.replaceChildren(...els);
  els.forEach((el) => el.init?.());
  startMotion(main);
});

function startMotion(main) {
  const hero = main.querySelector('.hero');
  requestAnimationFrame(() => requestAnimationFrame(() => hero?.classList.add('is-in')));
  initReveal(main);
  initCountUp(main);

  // Section counter: "SECTION 03/07" (sections with an id, excluding the marquee band)
  const secs = [...main.querySelectorAll(':scope > section[id]')];
  const lapNo = h('b', '01');
  const lapc = h('div.lapc.mono', { 'aria-hidden': 'true' }, `${t('lap.counter')} `, lapNo, `/${String(secs.length).padStart(2, '0')}`);
  document.body.append(lapc);

  const reduce = reduceMotion();
  const traces = hero ? [...hero.querySelectorAll('.trace--a, .trace--b')] : [];
  traces.forEach((p) => { const len = p.getTotalLength(); p.style.strokeDasharray = `${len}`; p.dataset.len = len; });
  const track = main.querySelector('.marquee__track');
  const lapEl = main.querySelector('.lap:not(.lap--static)');
  let mqX = 0; let lastIdx = -1;

  onScrollFrame((y, vh, vel) => {
    // telemetry traces "lap away" as the hero scrolls out
    if (!reduce && y < vh * 1.2) {
      const k = Math.min(1, y / vh);
      traces.forEach((p, i) => { p.style.strokeDashoffset = (p.dataset.len * k * (i ? 0.7 : 1)).toFixed(0); });
    }
    // marquee drifts, faster with scroll velocity
    if (track && !reduce) {
      mqX -= 0.5 + Math.min(12, Math.abs(vel) * 0.25);
      const w = track.scrollWidth / 2;
      if (-mqX > w) mqX += w;
      track.style.transform = `translate3d(${mqX.toFixed(1)}px,0,0)`;
    }
    let idx = 0;
    secs.forEach((s, i) => { if (s.getBoundingClientRect().top < vh * 0.5) idx = i; });
    if (idx !== lastIdx) { lastIdx = idx; lapNo.textContent = String(idx + 1).padStart(2, '0'); }
    // hide the counter while the pinned projects have their own counter, and near the footer
    const lapR = lapEl?.getBoundingClientRect();
    const inLap = lapR && lapR.top < vh * 0.5 && lapR.bottom > vh * 0.5;
    const nearEnd = y + vh > document.documentElement.scrollHeight - 160;
    lapc.classList.toggle('is-on', y > vh * 0.6 && !inLap && !nearEnd);
  });
}
