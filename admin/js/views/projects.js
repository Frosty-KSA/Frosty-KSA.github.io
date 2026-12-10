// Projects list: drag to reorder (= order on the site), status, featured, add, delete (with file clean-up offer).
import { h, icon } from '../../../js/shared/dom.js';
import { emptyProject, slugify } from '../../../js/shared/schema.js';
import { TEMPLATE_INFO, templateFields } from '../../../js/shared/templates.js';
import { collectAssetRefs } from '../../../js/shared/asset-refs.js';
import { state, touch, markDeleted } from '../state.js';
import { listEditor } from '../ui/list-editor.js';
import { openDialog } from '../ui/dialog.js';
import { thumb } from '../ui/asset-picker.js';
import { toast } from '../ui/toast.js';

const STATUS_LABEL = { published: 'Published', draft: 'Draft', hidden: 'Hidden' };

/** Paths used ONLY by this project (safe to offer for deletion). */
function filesOnlyUsedBy(doc, project) {
  const without = { ...doc, projects: doc.projects.filter((p) => p !== project) };
  const mine = collectAssetRefs({ projects: [project] });
  const others = collectAssetRefs(without);
  return [...mine.keys()].filter((p) => !others.has(p));
}

export async function deleteProject(project, { go } = {}) {
  const doc = state.doc;
  const files = filesOnlyUsedBy(doc, project);
  const boxes = files.map((p) => h('label.check', h('input', { type: 'checkbox', checked: true, value: p }), h('span', p.split('/').pop())));
  const choice = await openDialog({
    title: `Delete “${project.title?.en || 'project'}”?`,
    content: h('div',
      h('p', 'The project disappears from the site when you publish. Older versions stay in History and can be restored.'),
      files.length > 0 && [h('p', 'These files are used only by this project. Delete them too?'), h('div.checks', boxes)],
      h('p.muted', 'Links to this project from the timeline, awards or other projects are removed automatically.')),
    buttons: [{ label: 'Cancel', value: false }, { label: 'Delete project', value: true, kind: 'danger' }],
  });
  if (!choice) return false;
  const id = project.id;
  doc.projects.splice(doc.projects.indexOf(project), 1);
  for (const p of doc.projects) p.related = (p.related || []).filter((r) => r !== id);
  for (const list of [doc.timeline, doc.awards]) for (const it of list || []) if (it.projectId === id) it.projectId = '';
  for (const b of boxes) if (b.firstChild.checked) await markDeleted(b.firstChild.value);
  touch();
  toast('Project deleted. Publish to remove it from the site.');
  go?.('projects');
  return true;
}

export async function addProject(go) {
  const input = h('input.input', { type: 'text', 'aria-describedby': 'np-help' });
  const err = h('p.field__error', { hidden: true }, 'Type a title first.');
  let tpl = 'blank';
  const cards = Object.entries(TEMPLATE_INFO).map(([id, t]) => h('label.tpl-card',
    h('input', { type: 'radio', name: 'tpl', value: id, checked: id === 'blank', onchange: () => { tpl = id; } }),
    h('span.tpl-card__body', h('b', t.label), h('span', t.description))));
  const ok = await openDialog({
    title: 'New project', wide: true,
    content: h('div.new-project',
      h('label.field', h('span.field__label', 'Project title'), input,
        h('span.field__help#np-help', 'It starts as a draft, so it is not shown on the site until you set it to Published.'), err),
      h('fieldset.tpl-grid', h('legend.field__label', 'Start from'), cards),
      h('p.field__help', 'Templates add headings and [PLACEHOLDER: …] prompts only — no facts. The dashboard lists every placeholder still to fill.')),
    buttons: [{ label: 'Cancel', value: false }, { label: 'Create', value: true, kind: 'primary',
      onClick: () => { if (!input.value.trim()) { err.hidden = false; input.focus(); return false; } return true; } }],
  });
  const title = ok && input.value.trim();
  if (!title) return;
  const p = emptyProject({ title: { en: title }, slug: slugify(title), ...templateFields(tpl, state.doc) });
  state.doc.projects.unshift(p);
  touch();
  go(`project/${p.id}`);
}

export function render({ go }) {
  const doc = state.doc;
  const cats = new Map((doc.categories || []).map((c) => [c.id, c.label?.en || c.id]));
  const filter = h('input.input', { type: 'search', placeholder: 'Search projects…', 'aria-label': 'Search projects' });
  const list = listEditor({
    items: doc.projects,
    empty: 'No projects yet. Add your first one.',
    beforeDelete: async (p) => { await deleteProject(p); list.rerender(); return false; },
    render: (p) => {
      const star = h('button.icon-btn.star', { type: 'button', 'aria-pressed': String(!!p.featured), title: 'Featured on the home page', 'aria-label': `Featured: ${p.title?.en}` }, '★');
      star.onclick = () => { p.featured = !p.featured; star.setAttribute('aria-pressed', String(p.featured)); touch(); };
      const status = h('select.input.input--sm', { 'aria-label': 'Visibility' }, Object.entries(STATUS_LABEL).map(([v, l]) => h('option', { value: v, selected: p.status === v }, l)));
      status.onchange = () => { p.status = status.value; status.dataset.status = p.status; touch(); };
      status.dataset.status = p.status;
      const row = h('div.proj-row', { dataset: { search: `${p.title?.en} ${p.cardText?.en} ${cats.get(p.primaryCategory) || ''}`.toLowerCase() } },
        thumb(p.hero?.asset, 'image'),
        h('a.proj-row__main', { href: `#/project/${p.id}` },
          h('span.proj-row__title', p.title?.en || '(untitled)'),
          h('span.proj-row__meta', [cats.get(p.primaryCategory), p.period?.en].filter(Boolean).join(' · ') || 'No category yet')),
        h('div.proj-row__ctl', star, status, h('a.btn.btn--sm', { href: `#/project/${p.id}` }, 'Edit')));
      return row;
    },
  });
  filter.addEventListener('input', () => {
    const q = filter.value.trim().toLowerCase();
    list.querySelectorAll('.row-item').forEach((li) => { li.hidden = q && !li.querySelector('.proj-row')?.dataset.search.includes(q); });
  });
  return h('div.view',
    h('div.view__head', h('h1', 'Projects'), h('button.btn.btn--primary', { type: 'button', onclick: () => addProject(go) }, icon('plus'), 'New project')),
    h('p.muted', 'Drag (or use the arrows) to change the order on the site. ★ = shown in the featured scroll on the home page.'),
    filter, list);
}
