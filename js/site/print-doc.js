// Builds the printable portfolio (print.html): plain, paper-friendly HTML. Text stays real text, so the PDF the
// browser saves is selectable and searchable. Interactive media become static: 3D → preview image + link,
// comparisons → the two images side by side, charts → drawn once, videos/PDFs → titles with links.
import { h } from '../shared/dom.js';
import { t, loc, isPlaceholder } from '../shared/i18n.js';
import { renderMarkdown } from '../shared/markdown.js';
import { parseCsv } from '../shared/csv.js';
import { renderChart } from '../shared/chart.js';
import { assetUrl, isVisible } from './data.js';
import { categoryLabel } from './cards.js';

const ph = (v) => { const s = loc(v); return isPlaceholder(s) ? h('span.placeholder-text', s) : s; };
const has = (v) => !!loc(v);
const absolute = (doc, path) => {
  const base = doc.settings?.seo?.siteUrl;
  try { return new URL(path, base && /^https?:\/\//.test(base) ? (base.endsWith('/') ? base : `${base}/`) : location.href).href; } catch { return path; }
};
const pretty = (url) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
const img = (asset, alt, cls = '') => asset && h(`img${cls}`, { src: assetUrl(asset), alt: loc(alt), decoding: 'async' });

/** Heading for a part of the PDF: the owner's own home-section title (lines joined), else a print.* default. */
function secTitle(doc, type) {
  const sec = (doc.home?.sections || []).find((x) => x.type === type);
  // stacked headings break long words with a hyphen at the end of a line ("CERTIFI-\nCATES"): rejoin those without a space
  return loc(sec?.title).split('\n').map((l) => l.trim()).filter(Boolean).join('\n').replace(/-\n(?=\p{L})/gu, '').replace(/\n/g, ' ') || t(`print.${type}`);
}

export const PRINT_SECTIONS = ['about', 'projects', 'awards', 'timeline', 'skills', 'certificates', 'contact'];

/** Returns { el, ready } — `ready` resolves when charts are drawn and images have loaded (or failed). */
export function buildPrintDoc(doc, { projects, sections }) {
  const s = doc.settings || {};
  const pending = [];
  const want = (k) => sections.includes(k);
  const section = (key, title, ...kids) => h(`section.psec.psec--${key}`, h('h2.psec__h', title), ...kids);
  const projectNames = new Map((doc.projects || []).map((p) => [p.id, loc(p.title)]));

  const parts = [cover(doc)];
  if (want('about') && has(s.bio)) parts.push(section('about', secTitle(doc, 'about'), h('div.md', { html: renderMarkdown(loc(s.bio)) })));
  if (want('projects')) for (const p of projects) parts.push(projectBlock(doc, p, pending));
  const awards = (doc.awards || []).filter(isVisible);
  if (want('awards') && awards.length) {
    parts.push(section('awards', secTitle(doc, 'awards'), h('ul.plist', awards.map((a) => h('li',
      h('span.plist__when', ph(a.date)), h('span', h('strong', ph(a.title)), ' — ', ph(a.event),
        has(a.note) && h('span.pnote', ` · ${loc(a.note)}`),
        a.projectId && projectNames.get(a.projectId) && h('span.pmuted', ` (${projectNames.get(a.projectId)})`)))))));
  }
  const timeline = (doc.timeline || []).filter(isVisible);
  if (want('timeline') && timeline.length) {
    parts.push(section('timeline', secTitle(doc, 'timeline'), h('ul.plist', timeline.map((e) => h('li',
      h('span.plist__when', ph(e.period)), h('span', h('strong', ph(e.title)), has(e.org) && h('span.pmuted', ` — ${loc(e.org)}`),
        has(e.body) && h('span.pblock', ph(e.body))))))));
  }
  const skills = (doc.skills || []).filter(isVisible);
  if (want('skills') && skills.length) {
    parts.push(section('skills', secTitle(doc, 'skills'), h('div.pskills', skills.map((g) => h('div',
      h('h3', ph(g.group)), h('p', (g.items || []).filter((x) => has(x.name)).map((x) => loc(x.name) + (has(x.note) ? ` (${loc(x.note)})` : '')).join(' · ')))))));
  }
  const certs = (doc.certificates || []).filter(isVisible);
  if (want('certificates') && certs.length) {
    parts.push(section('certificates', secTitle(doc, 'certificates'), h('ul.plist', certs.map((c) => h('li',
      h('span.plist__when', ph(c.date)), h('span', h('strong', ph(c.title)), has(c.issuer) && h('span.pmuted', ` — ${loc(c.issuer)}`)))))));
  }
  if (want('contact')) parts.push(section('contact', secTitle(doc, 'contact'), contactList(doc)));

  const el = h('article.pdoc', parts);
  const images = () => [...el.querySelectorAll('img')].map((i) => (i.complete ? null : new Promise((r) => { i.onload = r; i.onerror = r; })));
  const ready = Promise.all(pending).then(() => Promise.all(images()));
  return { el, ready };
}

function cover(doc) {
  const s = doc.settings || {};
  // last line in the accent colour, like the site; a one-line name accents its last word
  let name = loc(s.name).split('\n').map((l) => l.trim()).filter(Boolean);
  if (name.length === 1 && name[0].includes(' ')) name = [name[0].replace(/\s+\S+$/, ''), name[0].split(/\s+/).pop()];
  return h('header.pcover',
    has(s.eyebrow) && h('p.pcover__eyebrow', ph(s.eyebrow)),
    h('h1.pcover__name', name.map((l, i) => h('span', { class: i === name.length - 1 ? 'is-accent' : '' }, l))),
    has(s.tagline) && h('p.pcover__tag', ph(s.tagline)),
    contactList(doc, true),
    h('p.pmuted.pcover__date', t('print.generated', { date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) })));
}

function contactList(doc, compact = false) {
  const s = doc.settings || {};
  const site = absolute(doc, './');
  return h(`ul.pcontact${compact ? '.pcontact--compact' : ''}`,
    s.email && h('li', h('span.pmuted', `${t('contact.email')}: `), h('a', { href: `mailto:${s.email}` }, s.email)),
    (s.links || []).filter((l) => l.url).map((l) => h('li', h('span.pmuted', `${loc(l.label)}: `), h('a', { href: l.url }, pretty(l.url)))),
    h('li', h('span.pmuted', `${t('print.website')}: `), h('a', { href: site }, pretty(site))));
}

function projectBlock(doc, p, pending) {
  const cats = [p.primaryCategory, ...(p.categories || []).filter((c) => c !== p.primaryCategory)].map((c) => categoryLabel(doc, c)).filter(Boolean);
  const facts = [['project.role', p.role], ['project.team', p.team], ['project.period', p.period], ['project.location', p.location]].filter(([, v]) => has(v));
  const results = (p.results || []).filter((r) => has(r.text));
  const stats = (p.stats || []).filter((x) => has(x.label) && x.value !== '');
  const url = absolute(doc, `./project.html?id=${p.id}`);
  const gallery = (p.gallery || []).filter((g) => g.asset).slice(0, 6);
  const charts = (p.charts || []).filter((c) => c.asset && c.x?.key && c.series?.length).map((c) => {
    const slot = h('div.pchart');
    pending.push(fetch(assetUrl(c.asset)).then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status)))).then((text) => {
      slot.replaceChildren(renderChart(parseCsv(text), {
        title: loc(c.title), caption: loc(c.caption), x: { key: c.x.key, label: loc(c.x.label), unit: c.x.unit || '' },
        series: c.series.map((sr) => ({ key: sr.key, name: loc(sr.name) || sr.key, unit: sr.unit || '', visible: sr.visible !== false })),
      }, { table: t('chart.table'), rows: t('chart.rows'), keys: t('chart.keys'), empty: t('chart.empty') }));
    }).catch(() => slot.replaceChildren(h('p.pmuted', `${loc(c.title)} — ${t('chart.error')}`))));
    return slot;
  });
  const extras = [
    ...(p.models || []).filter((m) => m.asset).map((m) => h('li', `${t('print.model3d')}${has(m.title) ? ` — ${loc(m.title)}` : ''}: `, h('a', { href: url }, pretty(url)))),
    ...(p.documents || []).filter((d) => d.asset).map((d) => { const u = absolute(doc, `./${d.asset}`); return h('li', `${loc(d.title) || t('project.documents')}: `, h('a', { href: u }, pretty(u))); }),
    ...(p.videos || []).filter((v) => v.videoId).map((v) => { const u = v.provider === 'vimeo' ? `https://vimeo.com/${v.videoId}` : `https://youtu.be/${v.videoId}`; return h('li', `${t('print.video')}${has(v.title) ? ` — ${loc(v.title)}` : ''}: `, h('a', { href: u }, pretty(u))); }),
    ...(p.links || []).filter((l) => l.url).map((l) => h('li', `${loc(l.label) || l.url}: `, h('a', { href: l.url }, pretty(l.url)))),
  ];
  return h('section.pproj',
    h('p.pproj__meta', [cats.join(' · '), loc(p.period)].filter(Boolean).join(' — ')),
    h('h2.pproj__title', ph(p.title)),
    has(p.statusNote) && h('p.pnote', ph(p.statusNote)),
    has(p.summary) && h('p.pproj__summary', ph(p.summary)),
    facts.length > 0 && h('dl.pfacts', facts.map(([k, v]) => h('div', h('dt', t(k)), h('dd', ph(v))))),
    p.hero?.asset && h('figure.pfig.pfig--hero', img(p.hero.asset, p.hero.alt)),
    results.length > 0 && h('div.pbox', h('h3', t('project.results')), h('ul', results.map((r) => h('li', ph(r.text))))),
    stats.length > 0 && h('div.pbox', h('h3', t('project.stats')), h('ul.pstats', stats.map((x) => h('li', h('strong', `${x.value}${x.unit ? ` ${x.unit}` : ''}`), ' ', loc(x.label))))),
    (p.tools || []).length > 0 && h('p.ptools', h('strong', `${t('project.tools')}: `), p.tools.join(' · ')),
    has(p.body) && h('div.md.pproj__body', { html: renderMarkdown(loc(p.body), { topLevel: 3 }) }),
    gallery.length > 0 && h('div.pgrid', gallery.map((g) => h('figure.pfig', img(g.asset, g.alt), has(g.caption) && h('figcaption', ph(g.caption))))),
    (p.comparisons || []).filter((c) => c.before && c.after).map((c) => h('figure.pfig.pcompare',
      h('div.pcompare__pair',
        h('div', img(c.before, c.alt), h('span.pcompare__tag', loc(c.labelBefore) || t('compare.before'))),
        h('div', img(c.after, { en: '' }), h('span.pcompare__tag', loc(c.labelAfter) || t('compare.after')))),
      has(c.caption) && h('figcaption', ph(c.caption)))),
    charts,
    extras.length > 0 && h('div.pbox', h('h3', t('print.more')), h('ul.plinks', extras)),
    h('p.pproj__url', h('span.pmuted', `${t('print.online')}: `), h('a', { href: url }, pretty(url))));
}
