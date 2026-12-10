// Home page section renderers. Each returns a <section> (or null when it has nothing to show).
import { h, icon } from '../shared/dom.js';
import { t, loc, isPlaceholder } from '../shared/i18n.js';
import { renderMarkdown } from '../shared/markdown.js';
import { assetUrl, isVisible, pageUrl, PREVIEW } from './data.js';
import { splitLetters, tracePath } from './motion.js';
import { projectUrl } from './cards.js';

/** Stacked heading: one line per "\n"; the last line is accented by CSS. */
export function stackTitle(text, id, cls = 'stack--md', tag = 'h2') {
  const lines = loc(text).split('\n').map((s) => s.trim()).filter(Boolean);
  if (!lines.length) return null;
  return h(`${tag}.stack.${cls}`, { id }, lines.map((l) => h('span', l)));
}

/** Plain text that is visibly marked when it is still a placeholder. */
export function txt(value, tag = 'span', cls = '') {
  const s = loc(value);
  if (!s) return null;
  return h(`${tag}${cls ? `.${cls}` : ''}`, { class: isPlaceholder(s) ? 'placeholder-text' : null }, s);
}

function md(value, cls = 'md') {
  const s = loc(value);
  if (!s) return null;
  return h(`div.${cls}`, { class: isPlaceholder(s) ? 'has-placeholder' : null, html: renderMarkdown(s) });
}

function head(sec) {
  const title = stackTitle(sec.title, `${sec.id}-h`);
  if (!title && !loc(sec.intro)) return null;
  return h('div.sec__head', h('div.reveal', title), loc(sec.intro) && h('p.sec__intro.reveal', loc(sec.intro)));
}

function shell(sec, cls, ...children) {
  return h(`section.sec.wrap.${cls}`, { id: sec.id, 'aria-labelledby': stackTitle(sec.title) ? `${sec.id}-h` : null }, head(sec), children);
}

export function heroSection(doc, sec) {
  const s = doc.settings;
  const words = loc(s.name).trim().split(/\s+/);
  const last = words.length > 1 ? words.pop() : null;
  const lines = last ? [h('span.line.outline', words.join(' ')), h('span.line', last)] : [h('span.line', words.join(' '))];
  lines.forEach((l, i) => splitLetters(l, i * 180));
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'traces'); svg.setAttribute('viewBox', '0 0 1600 900');
  svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = [['a', 7, 330, 90], ['b', 19, 560, 140], ['c', 31, 700, 60]]
    .map(([k, seed, base, amp]) => `<path class="trace trace--${k}" d="${tracePath(seed, base, amp)}"/>`).join('');
  const stats = (s.heroStats || []).filter((x) => x.visible !== false && String(x.value ?? '').trim() && loc(x.label));
  return h('section.hero', { id: sec.id, 'aria-labelledby': 'hero-name' },
    svg, h('div.hero__grid', { 'aria-hidden': 'true' }),
    h('div.hero__inner',
      loc(s.eyebrow) && h('p.mono.hero__eyebrow', h('span.dot', { 'aria-hidden': 'true' }), loc(s.eyebrow)),
      h('h1.stack.hero__name#hero-name', lines),
      txt(s.tagline, 'p', 'hero__tag')),
    stats.length ? h('dl.hero__readout.mono', stats.map((x) => h('div',
      h('dt', loc(x.label)),
      h('dd', /^\d+(\.\d+)?$/.test(x.value) ? h('span', { dataset: { count: x.value } }, x.value) : x.value, x.unit && h('small', x.unit)),
      loc(x.caption) && h('dd.hero__cap', loc(x.caption))))) : null,
    h('p.hero__scroll.mono', { 'aria-hidden': 'true' }, t('hero.scroll'), icon('down')),
  );
}

export function marqueeSection(doc) {
  const items = (doc.settings.marquee || []).map((m) => loc(m.text)).filter(Boolean);
  if (!items.length) return null;
  const row = () => items.flatMap((x) => [h('span', x), h('i', { 'aria-hidden': 'true' }, '/')]);
  return h('div.marquee', { role: 'region', 'aria-label': items.join(', ') },
    h('div.marquee__track', { 'aria-hidden': 'true' }, row(), h('span.marquee__copy', row())));
}

export function aboutSection(doc, sec) {
  if (!loc(doc.settings.bio).trim()) return null;
  return shell(sec, 'about', h('div.about__body.reveal', md(doc.settings.bio)));
}

export function timelineSection(doc, sec) {
  const items = (doc.timeline || []).filter(isVisible);
  if (!items.length) return null;
  const projects = new Set((doc.projects || []).filter(isVisible).map((p) => p.id));
  return shell(sec, 'timeline', h('ol.rows', { role: 'list' }, items.map((e) => {
    const inner = [
      h('span.mono.row__y', txt(e.period)),
      h('span.row__t', txt(e.title), loc(e.org) && h('span.row__org.mono', txt(e.org))),
      h('span.row__b', txt(e.body)),
    ];
    const li = h('li.reveal');
    li.append(e.projectId && projects.has(e.projectId)
      ? h('a.row', { href: projectUrl({ id: e.projectId }) }, inner)
      : h('div.row', inner));
    return li;
  })));
}

export function awardsSection(doc, sec) {
  const items = (doc.awards || []).filter(isVisible);
  if (!items.length) return null;
  const projects = new Set((doc.projects || []).filter(isVisible).map((p) => p.id));
  return shell(sec, 'awards', h('div.podium', items.map((a) => {
    // a second result shown alongside (e.g. the national placement next to a regional one)
    const inner = [h('span.mono.muted', txt(a.date)), h('span.award__pos', txt(a.title)), h('span.award__t.muted', txt(a.event)),
      loc(a.note) && h('span.award__note.mono', loc(a.note))];
    return a.projectId && projects.has(a.projectId)
      ? h('a.award.reveal', { href: projectUrl({ id: a.projectId }) }, inner)
      : h('div.award.reveal', inner);
  })));
}

export function skillsSection(doc, sec) {
  const groups = (doc.skills || []).filter(isVisible);
  if (!groups.length) return null;
  return shell(sec, 'skills-sec', h('div.skills', groups.map((g) => h('div.reveal',
    h('h3.mono', loc(g.group)),
    h('ul', { role: 'list' }, (g.items || []).filter((x) => loc(x.name)).map((x) =>
      h('li.skill', h('span', loc(x.name)), loc(x.note) && h('small', loc(x.note)))))))));
}

export function certificatesSection(doc, sec) {
  const items = (doc.certificates || []).filter(isVisible);
  if (!items.length) return null;
  return shell(sec, 'certs-sec', h('ul.certs', { role: 'list' }, items.map((c) => h('li.cert.reveal',
    h('span', h('strong', txt(c.title)), h('span.mono.muted', { style: { display: 'block', marginTop: '4px' } }, txt(c.issuer))),
    h('span.mono.muted', txt(c.date)),
    c.asset && h('a.mono', { href: assetUrl(c.asset), target: '_blank', rel: 'noopener' }, 'PDF')))));
}

export function contactSection(doc, sec) {
  const s = doc.settings;
  const cv = s.cv?.asset;
  return shell(sec, 'contact', h('div.contact__links.reveal',
    s.email && h('a.clink', { href: `mailto:${s.email}` }, h('span.mono', t('contact.email')), s.email),
    (s.links || []).filter((l) => l.url).map((l) => h('a.clink', { href: l.url, target: '_blank', rel: 'me noopener' },
      h('span.mono', loc(l.label)), l.url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, ''))),
    cv ? h('a.clink', { href: assetUrl(cv), download: '' }, h('span.mono', loc(s.cv.label) || t('contact.cv')), t('contact.cvDownload'))
      : PREVIEW && h('div.clink', h('span.mono', loc(s.cv?.label) || t('contact.cv')), h('span.muted', t('contact.cvMissing')))),
  h('div.home-end'));
}

export function customSection(doc, sec) {
  if (!loc(sec.body).trim() && !loc(sec.intro).trim()) return null;
  return shell(sec, 'custom', h('div.custom__body.reveal', md(sec.body)));
}

export { pageUrl };
