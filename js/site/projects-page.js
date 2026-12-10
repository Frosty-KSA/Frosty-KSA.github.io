// Projects list with category filters (?cat=<id> keeps the filter in the URL so it can be shared).
import { boot, setTitle } from './boot.js';
import { h, icon } from '../shared/dom.js';
import { t, loc } from '../shared/i18n.js';
import { filterValid, validateProject } from '../shared/validate.js';
import { isVisible, pageUrl } from './data.js';
import { projectCard, initGlow } from './cards.js';
import { stackTitle } from './sections.js';
import { initReveal } from './motion.js';

boot((doc) => {
  setTitle(t('nav.projects'), loc(doc.settings.name));
  const main = document.getElementById('main');
  const projects = filterValid(doc.projects, (p, i, c) => validateProject(p, i, c, doc)).filter(isVisible);
  const inCat = (p, id) => p.primaryCategory === id || (p.categories || []).includes(id);
  const cats = (doc.categories || []).filter((c) => projects.some((p) => inCat(p, c.id)));

  const grid = h('div.card-grid', { id: 'project-grid', 'aria-live': 'polite' });
  const empty = h('p.muted.projects-empty', { hidden: true }, t('projects.empty'));
  const buttons = [{ id: '', label: t('projects.filterAll') }, ...cats.map((c) => ({ id: c.id, label: loc(c.label) }))]
    .map((c) => h('button.filter', { type: 'button', dataset: { cat: c.id }, 'aria-pressed': 'false', onclick: () => apply(c.id, true) },
      c.label, h('span.filter__n.mono', String(c.id ? projects.filter((p) => inCat(p, c.id)).length : projects.length))));

  function apply(cat, push) {
    if (cat && !cats.some((c) => c.id === cat)) cat = '';
    buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cat === cat)));
    const list = projects.filter((p) => !cat || inCat(p, cat));
    grid.replaceChildren(...list.map((p, i) => projectCard(doc, p, i, { headingLevel: 2 })));
    empty.hidden = list.length > 0;
    if (push) {
      const url = new URL(location.href);
      if (cat) url.searchParams.set('cat', cat); else url.searchParams.delete('cat');
      history.replaceState(null, '', url);
    }
  }

  main.replaceChildren(h('section.projects-page.wrap', { 'aria-labelledby': 'projects-h' },
    h('div.sec__head',
      stackTitle(doc.strings['projects.heading'] || { en: t('projects.heading') }, 'projects-h', 'stack--md', 'h1'),
      t('projects.intro') && h('p.sec__intro', t('projects.intro'))),
    h('div.filters', { role: 'group', 'aria-label': t('projects.filterLabel') }, buttons),
    grid, empty,
    h('p.projects-pdf', h('a.pill.pill--ghost', { href: pageUrl('./print.html') }, icon('file'), t('print.button')))));
  apply(new URLSearchParams(location.search).get('cat') || '', false);
  initGlow(grid);
  initReveal(main);
});
