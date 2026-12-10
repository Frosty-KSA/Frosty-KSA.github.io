// Timeline, Awards, Certificates and Categories: simple reorderable lists.
import { h, icon } from '../../../js/shared/dom.js';
import { emptyTimeline, emptyAward, emptyCertificate, newId } from '../../../js/shared/schema.js';
import { state, touch } from '../state.js';
import { loc, select, statusControl } from '../ui/fields.js';
import { listEditor } from '../ui/list-editor.js';
import { assetField } from '../ui/asset-picker.js';
import { confirmDialog } from '../ui/dialog.js';

const projectOptions = () => [['', '— none —'], ...state.doc.projects.map((p) => [p.id, p.title?.en || p.id])];
const badge = (it) => h(`span.chip.chip--${it.status}`, it.status);

/** Collapsible row: summary line + full editor. New items open automatically. */
function row(summary, body, open = false) {
  return h('details.item', { open }, h('summary.item__sum', summary), h('div.item__body', body));
}

const VIEWS = {
  timeline: {
    title: 'Timeline', key: 'timeline', add: 'Add entry', create: emptyTimeline,
    intro: 'Shown as the “lap history” list on the home page, in this order (newest first works best).',
    summary: (t) => [h('span.mono.muted', t.period?.en || '—'), h('b', t.title?.en || '(untitled)'), badge(t)],
    fields: (t) => [statusControl(t), loc(t, 'period', 'Period', { placeholder: 'e.g. 2023 – 2024' }), loc(t, 'title', 'Title / role', { wide: true }),
      loc(t, 'org', 'Organisation / team'), loc(t, 'body', 'Description', { multiline: true, wide: true }),
      select(t, 'projectId', 'Links to project (optional)', projectOptions())],
  },
  awards: {
    title: 'Awards', key: 'awards', add: 'Add award', create: emptyAward,
    intro: 'Shown in the “podium finishes” section of the home page.',
    summary: (a) => [h('span.mono.muted', a.date?.en || '—'), h('b', a.title?.en || '(untitled)'), a.note?.en && h('span.muted', `+ ${a.note.en}`), badge(a)],
    fields: (a) => [statusControl(a), loc(a, 'title', 'Award / placement', { wide: true, placeholder: 'e.g. 2nd place' }), loc(a, 'event', 'Event'),
      loc(a, 'note', 'Result shown alongside (optional)', { placeholder: 'e.g. 7th — Nationals', help: 'Use this for the national result next to a regional placement, so both always appear together.' }),
      loc(a, 'date', 'Date / season'), select(a, 'projectId', 'Project (optional)', projectOptions())],
  },
  certificates: {
    title: 'Certificates', key: 'certificates', add: 'Add certificate', create: emptyCertificate,
    intro: 'Shown in the certificates section of the home page. Attach the PDF so visitors can open it.',
    summary: (c) => [h('b', c.title?.en || '(untitled)'), h('span.muted', c.issuer?.en || ''), badge(c)],
    fields: (c) => [statusControl(c), loc(c, 'title', 'Certificate name', { wide: true }), loc(c, 'issuer', 'Issued by'), loc(c, 'date', 'Date'),
      assetField(c, 'asset', 'Certificate file (PDF, optional)', 'pdf')],
  },
};

function categoriesView() {
  const doc = state.doc;
  const used = (id) => doc.projects.filter((p) => p.primaryCategory === id || (p.categories || []).includes(id));
  return h('div.view',
    h('div.view__head', h('h1', 'Categories')),
    h('p.muted', 'Filters on the projects page, in this order. A project can be in several categories.'),
    listEditor({
      items: doc.categories, compact: true, addLabel: 'Add category',
      create: () => ({ id: newId('cat'), label: { en: '' } }),
      beforeDelete: async (c) => {
        const ps = used(c.id);
        if (ps.length) {
          const msg = h('div', h('p', `“${c.label?.en}” is used by ${ps.length} project(s):`), h('ul', ps.map((p) => h('li', p.title?.en))), h('p', 'Delete it and remove it from those projects?'));
          if (!(await confirmDialog('Category in use', msg, { confirmLabel: 'Delete', danger: true }))) return false;
          for (const p of ps) { if (p.primaryCategory === c.id) p.primaryCategory = ''; p.categories = (p.categories || []).filter((x) => x !== c.id); }
          touch();
          return true;
        }
        return confirmDialog('Delete category?', `Delete “${c.label?.en || 'this category'}”?`, { confirmLabel: 'Delete', danger: true });
      },
      render: (c) => h('div.inline-fields', loc(c, 'label', 'Name'), h('span.muted.mono', `${used(c.id).length} project(s)`)),
    }));
}

export function render({ name }) {
  if (name === 'categories') return categoriesView();
  const v = VIEWS[name];
  const items = (state.doc[v.key] ||= []);
  const fresh = new Set();
  const list = listEditor({
    items, addLabel: v.add, name: (it) => `“${it.title?.en || 'this entry'}”`,
    create: () => { const it = v.create(); fresh.add(it); return it; },
    render: (it) => {
      const sum = h('span.item__line', v.summary(it));
      const body = h('div.fields', v.fields(it));
      body.addEventListener('input', () => sum.replaceChildren(...v.summary(it)));
      body.addEventListener('click', (e) => { if (e.target.closest('.seg__btn')) sum.replaceChildren(...v.summary(it)); });
      return row(sum, body, fresh.has(it));
    },
  });
  return h('div.view',
    h('div.view__head', h('h1', v.title)),
    h('p.muted', v.intro, ' New entries start as drafts.'),
    h('p.muted', icon('dots'), ' Click an entry to open it. Drag or use the arrows to reorder.'),
    list);
}

