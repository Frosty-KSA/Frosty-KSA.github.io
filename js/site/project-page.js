// Project detail page: project.html?id=p_xxxxxxxx (the id never changes, so shared links never break).
import { boot, setTitle } from './boot.js';
import { h, icon } from '../shared/dom.js';
import { t, loc, isPlaceholder } from '../shared/i18n.js';
import { renderMarkdown } from '../shared/markdown.js';
import { filterValid, validateProject } from '../shared/validate.js';
import { isVisible, pageUrl, PREVIEW } from './data.js';
import { projectCard, categoryLabel, mediaBox, initGlow, projectUrl } from './cards.js';
import { renderGallery } from './gallery.js';
import { renderComparison } from './compare.js';
import { renderChartBlock } from './charts.js';
import { renderModel, renderDocument, renderVideo } from './project-media.js';
import { initReveal } from './motion.js';

boot((doc) => {
  const main = document.getElementById('main');
  const params = new URLSearchParams(location.search);
  const id = params.get('id') || '';
  const projects = filterValid(doc.projects, (p, i, c) => validateProject(p, i, c, doc)).filter(isVisible);
  // Also accept an old slug link (?p=slug) and redirect it to the permanent id
  const p = projects.find((x) => x.id === id) || projects.find((x) => x.slug && x.slug === params.get('p'));
  if (!p) { renderNotFound(doc, main); return; }
  if (p.id !== id) history.replaceState(null, '', projectUrl(p));
  setTitle(loc(p.title), loc(doc.settings.name));
  const desc = document.querySelector('meta[name="description"]');
  if (desc && loc(p.cardText)) desc.content = loc(p.cardText);

  // replaceChildren() would print an empty block (null/false) as text, so empty blocks are filtered out
  main.replaceChildren(...[
    header(doc, p),
    p.hero?.asset || PREVIEW ? h('div.proj-hero.wrap.reveal', mediaBox(p.hero?.asset, p.hero?.alt, { cls: 'proj-hero__media', eager: true, seed: p.id, label: categoryLabel(doc, p.primaryCategory) })) : null,
    body(doc, p),
    block('gallery', t('project.gallery'), renderGallery(p.gallery || [])),
    block('compare', t('project.compare'), ...(p.comparisons || []).map((c) => renderComparison(c, doc))),
    block('charts', t('project.charts'), ...(p.charts || []).map(renderChartBlock)),
    block('models', t('project.models'), ...(p.models || []).map((m) => renderModel(m, doc))),
    block('documents', t('project.documents'), ...(p.documents || []).map(renderDocument)),
    block('videos', t('project.videos'), ...(p.videos || []).map(renderVideo)),
    related(doc, p, projects),
    pager(p, projects),
  ].filter(Boolean));
  initReveal(main);
  initGlow(main);
});

function header(doc, p) {
  const cats = [p.primaryCategory, ...(p.categories || []).filter((c) => c !== p.primaryCategory)].map((c) => categoryLabel(doc, c)).filter(Boolean);
  const facts = [['project.role', p.role], ['project.team', p.team], ['project.period', p.period], ['project.location', p.location]]
    .filter(([, v]) => loc(v));
  return h('header.proj-head.wrap',
    h('a.proj-back.mono', { href: pageUrl('./projects.html') }, icon('back'), t('project.back')),
    h('p.proj-cats.mono', cats.join(' · '), loc(p.statusNote) && h('span.badge', loc(p.statusNote)),
      p.status !== 'published' && h('span.badge.badge--draft', p.status)),
    h('h1.stack.stack--md.proj-title', h('span', loc(p.title))),
    loc(p.summary) && h('p.proj-summary', ph(p.summary)),
    facts.length ? h('dl.facts', facts.map(([k, v]) => h('div', h('dt.mono', t(k)), h('dd', ph(v))))) : null,
  );
}

const ph = (v) => {
  const s = loc(v);
  return isPlaceholder(s) ? h('span.placeholder-text', s) : s;
};

function body(doc, p) {
  const results = (p.results || []).filter((r) => loc(r.text));
  const stats = (p.stats || []).filter((s) => loc(s.label));
  const tools = (p.tools || []).filter(Boolean);
  const links = (p.links || []).filter((l) => l.url);
  const label = h('span', t('project.share'));
  const share = h('button.pill.pill--ghost.share', { type: 'button' }, icon('link'), label);
  share.onclick = async () => {
    // the share page (p/<id>/, written on publish) carries the link-preview tags and forwards to this page
    const url = new URL(!PREVIEW && p.status === 'published' ? `./p/${p.id}/` : `./project.html?id=${p.id}`, location.href).href;
    try { await navigator.clipboard.writeText(url); label.textContent = t('project.copied'); }
    catch { prompt(t('project.share'), url); }
    setTimeout(() => { label.textContent = t('project.share'); }, 2200);
  };
  const md = loc(p.body);
  return h('div.proj-body.wrap',
    h('article.proj-text.md.reveal', { html: md ? renderMarkdown(md, { topLevel: 2 }) : '' }),
    h('aside.proj-aside.reveal',
      results.length ? h('section', h('h2.mono', t('project.results')), h('ol.results', { role: 'list' }, results.map((r) => h('li', ph(r.text))))) : null,
      stats.length ? h('section', h('h2.mono', t('project.stats')), h('dl.stats', stats.map((s) => h('div',
        h('dd', h('span.stats__v', s.value), s.unit && h('small', s.unit)), h('dt', loc(s.label)))))) : null,
      tools.length ? h('section', h('h2.mono', t('project.tools')), h('ul.chips', { role: 'list' }, tools.map((x) => h('li', x)))) : null,
      links.length ? h('section', h('h2.mono', t('project.links')), h('ul.plain', { role: 'list' }, links.map((l) => h('li',
        h('a', { href: l.url, target: '_blank', rel: 'noopener' }, loc(l.label) || l.url, ' ', icon('external')))))) : null,
      h('div.share-row', share,
        h('a.pill.pill--ghost.share', { href: pageUrl(`./print.html?ids=${p.id}&sections=projects`) }, icon('file'), t('print.button')))));
}

function block(key, title, ...children) {
  const items = children.filter(Boolean);
  if (!items.length) return null;
  return h(`section.proj-block.wrap.proj-${key}`, h('h2.stack.stack--sm.reveal', h('span', title)), h('div.proj-block__items', items));
}

function related(doc, p, projects) {
  const list = (p.related || []).map((id) => projects.find((x) => x.id === id)).filter(Boolean);
  if (!list.length) return null;
  return h('section.proj-block.wrap', h('h2.stack.stack--sm.reveal', h('span', t('project.related'))),
    h('div.card-grid', list.map((x) => projectCard(doc, x))));
}

function pager(p, projects) {
  const i = projects.indexOf(p);
  const next = projects[(i + 1) % projects.length];
  if (!next || next === p) return null;
  return h('nav.pager.wrap', { 'aria-label': t('nav.projects') },
    h('a.pager__next', { href: projectUrl(next) }, h('span.mono.muted', `${String(projects.indexOf(next) + 1).padStart(2, '0')} / ${String(projects.length).padStart(2, '0')}`),
      h('span.pager__t', loc(next.title)), icon('arrow')));
}

function renderNotFound(doc, main) {
  setTitle(t('project.notFound'), loc(doc.settings.name));
  main.replaceChildren(h('div.load-error',
    h('p.stack.stack--sm', ...loc(doc.strings['notFound.heading']).split('\n').map((l) => h('span', l))),
    h('p', t('project.notFound')),
    h('p', h('a.pill', { href: pageUrl('./projects.html') }, t('project.back')))));
}
