// Edit one project. The card text is its own field (never generated from other fields).
import { h, icon } from '../../../js/shared/dom.js';
import { newId, slugify } from '../../../js/shared/schema.js';
import { state, touch, flushSave } from '../state.js';
import { loc, text, toggle, select, checklist, tags, section, statusControl, field } from '../ui/fields.js';
import { markdownField } from '../ui/md-editor.js';
import { listEditor } from '../ui/list-editor.js';
import { mediaPanels } from './project-media.js';
import { deleteProject } from './projects.js';
import { siteUrl } from '../config.js';
import { TEMPLATE_INFO } from '../../../js/shared/templates.js';

export function render({ params, go }) {
  const p = state.doc.projects.find((x) => x.id === params[0]);
  if (!p) return h('div.view', h('h1', 'Project not found'), h('p', 'It may have been deleted.'), h('a.btn', { href: '#/projects' }, 'Back to projects'));
  for (const k of ['results', 'stats', 'tools', 'gallery', 'comparisons', 'charts', 'models', 'documents', 'videos', 'related', 'links', 'categories']) if (!Array.isArray(p[k])) p[k] = [];
  p.hero ||= { asset: '', alt: { en: '' } };

  const titleEl = h('h1', p.title?.en || 'Untitled project');
  const cats = (state.doc.categories || []).map((c) => [c.id, c.label?.en || c.id]);
  const others = state.doc.projects.filter((x) => x !== p).map((x) => [x.id, x.title?.en || x.id]);

  const preview = async () => { await flushSave(); window.open(siteUrl(`project.html?id=${p.id}&preview=1`), '_blank', 'noopener'); };

  const cardText = loc(p, 'cardText', 'Card text', {
    multiline: true, rows: 3, wide: true,
    help: 'The full description shown on this project’s card on the home page and the projects page: your role, the tools you used and every result or placement. Written by you — it is never generated from other fields.',
  });
  cardText.classList.add('field--highlight');

  return h('div.view.view--edit',
    h('div.view__head',
      h('div', h('a.back', { href: '#/projects' }, icon('back'), 'Projects'), titleEl),
      h('div.btn-row',
        h('button.btn.btn--ghost', { type: 'button', onclick: preview }, icon('eye'), 'Preview'),
        h('button.btn.btn--ghost.btn--danger-text', { type: 'button', onclick: () => deleteProject(p, { go }) }, icon('trash'), 'Delete'))),
    TEMPLATE_INFO[p.template]?.media.length ? h('details.tpl-hint',
      h('summary', `Template: ${TEMPLATE_INFO[p.template].label} — suggested media`),
      h('ul', TEMPLATE_INFO[p.template].media.map((m) => h('li', m)))) : null,

    section('Visibility',
      statusControl(p),
      toggle(p, 'featured', 'Featured — show in the pinned project scroll on the home page')),

    section('Card (home page & projects list)',
      loc(p, 'title', 'Title', { wide: true, onInput: (v) => { titleEl.textContent = v || 'Untitled project'; } }),
      cardText,
      loc(p, 'period', 'Period', { placeholder: 'e.g. 2023–24' }),
      select(p, 'primaryCategory', 'Main category', [['', '— choose —'], ...cats], { help: 'Shown on the card. Manage the list in Categories.' }),
      checklist(p.categories, 'Also show under these categories (filters)', cats)),

    section('Project page',
      loc(p, 'summary', 'Short summary (under the title)', { multiline: true, rows: 2, wide: true }),
      loc(p, 'role', 'Your role'),
      loc(p, 'team', 'Team'),
      loc(p, 'location', 'Location'),
      loc(p, 'statusNote', 'Status note (optional)', { help: 'A small badge, e.g. “Design in progress — not built yet”. Leave empty for none.' }),
      h('div.field--wide', markdownField(p, 'body', 'Long description'))),

    section('Results & placements',
      h('p.field__help', 'Every placement and result, one per line. Shown in the project page sidebar.'),
      listEditor({
        items: p.results, compact: true, addLabel: 'Add result', name: (r) => `“${r.text?.en || 'this result'}”`,
        create: () => ({ id: newId('r'), text: { en: '' } }),
        render: (r) => loc(r, 'text', 'Result', { placeholder: 'e.g. 2nd place, Jeddah Regionals' }),
      })),

    section('Key numbers',
      h('p.field__help', 'Big readouts on the project page, e.g. “Final car mass · 50.8 · g”.'),
      listEditor({
        items: p.stats, compact: true, addLabel: 'Add number', name: (s) => `“${s.label?.en || 'this number'}”`,
        create: () => ({ id: newId('st'), label: { en: '' }, value: '', unit: '' }),
        render: (s) => h('div.inline-fields', loc(s, 'label', 'Label'), text(s, 'value', 'Value'), text(s, 'unit', 'Unit')),
      })),

    section('Tools & software',
      tags(p.tools, 'Tools', { help: 'Shown as chips on the project page.' })),

    ...mediaPanels(p),

    section('Links',
      listEditor({
        items: p.links, compact: true, addLabel: 'Add link', name: (l) => `“${l.label?.en || l.url || 'this link'}”`,
        create: () => ({ id: newId('l'), label: { en: '' }, url: 'https://' }),
        render: (l) => h('div.inline-fields', loc(l, 'label', 'Link text'), text(l, 'url', 'Address (https://…)', { type: 'url' })),
      })),

    section('Related projects',
      checklist(p.related, 'Show these at the bottom of the project page', others)),

    section('Address',
      slugField(p),
      field('Permanent ID', h('input.input.input--mono', { type: 'text', value: p.id, readonly: true }), { help: `Link: project.html?id=${p.id}` })),
  );
}

function slugField(p) {
  const input = h('input.input.input--mono', { type: 'text', value: p.slug || '' });
  input.addEventListener('change', () => { p.slug = slugify(input.value || p.title?.en); input.value = p.slug; touch(); });
  return field('Readable name (optional)', input, { help: 'Only cosmetic. Links always use the permanent ID below, so changing the title or this never breaks shared links.' });
}
