// print.html — printable portfolio. ?ids=p_a,p_b picks projects (default: all published, site order),
// ?sections=about,projects,… picks parts, ?auto=1 opens the print window once everything has loaded.
import { boot, setTitle } from './boot.js';
import { h } from '../shared/dom.js';
import { t, loc } from '../shared/i18n.js';
import { filterValid, validateProject } from '../shared/validate.js';
import { isVisible } from './data.js';
import { buildPrintDoc, PRINT_SECTIONS } from './print-doc.js';

boot((doc) => {
  const main = document.getElementById('main');
  const params = new URLSearchParams(location.search);
  const all = filterValid(doc.projects, (p, i, c) => validateProject(p, i, c, doc)).filter(isVisible);
  const ids = params.get('ids') ? params.get('ids').split(',').filter((id) => all.some((p) => p.id === id)) : all.map((p) => p.id);
  const chosen = new Set(ids);
  const sections = new Set((params.get('sections') || PRINT_SECTIONS.join(',')).split(',').filter((s) => PRINT_SECTIONS.includes(s)));
  setTitle(t('print.title'), loc(doc.settings.name).replace(/\n/g, ' '));

  const paper = h('div.ppaper');
  const warn = h('p.pbar__warn', { role: 'status', hidden: true });
  let ready = Promise.resolve();
  const draw = () => {
    const projects = all.filter((p) => chosen.has(p.id));
    const built = buildPrintDoc(doc, { projects, sections: [...sections] });
    paper.replaceChildren(built.el);
    ready = built.ready;
    const n = [...built.el.querySelectorAll('.placeholder-text')].length;
    warn.hidden = !n; warn.textContent = n ? t('print.placeholders', { n }) : '';
    const q = new URLSearchParams();
    if (projects.length !== all.length) q.set('ids', projects.map((p) => p.id).join(','));
    if (sections.size !== PRINT_SECTIONS.length) q.set('sections', [...sections].join(','));
    if (params.has('preview')) q.set('preview', '1');
    history.replaceState(null, '', `${location.pathname}${q.size ? `?${q}` : ''}`);
  };
  const box = (label, checked, onchange) => h('label.pbar__check', h('input', { type: 'checkbox', checked, onchange: (e) => { onchange(e.target.checked); draw(); } }), h('span', label));
  const projBoxes = all.map((p) => box(loc(p.title), chosen.has(p.id), (on) => (on ? chosen.add(p.id) : chosen.delete(p.id))));
  const setAll = (on) => { all.forEach((p) => (on ? chosen.add(p.id) : chosen.delete(p.id))); projBoxes.forEach((b) => { b.firstChild.checked = on; }); draw(); };
  const save = h('button.pill', { type: 'button', onclick: async () => { save.disabled = true; await ready; save.disabled = false; print(); } }, t('print.save'));
  const bar = h('aside.pbar', { 'aria-label': t('print.title') },
    h('div.pbar__head', h('h1.pbar__title', t('print.title')), save),
    h('p.pbar__help', t('print.help')), warn,
    h('fieldset.pbar__group', h('legend', t('print.sections')),
      PRINT_SECTIONS.map((k) => box(k === 'projects' ? t('print.projects') : t(`print.${k}`), sections.has(k), (on) => (on ? sections.add(k) : sections.delete(k))))),
    h('fieldset.pbar__group', h('legend', t('print.projects'),
      h('button.pbar__link', { type: 'button', onclick: () => setAll(true) }, t('print.all')),
      h('button.pbar__link', { type: 'button', onclick: () => setAll(false) }, t('print.none'))), projBoxes));
  main.replaceChildren(h('div.pwrap', bar, paper));
  draw();
  if (params.get('auto') === '1') ready.then(() => setTimeout(() => print(), 300));
});
