// Skills: groups (reorderable), each with reorderable skills (name + optional note).
import { h } from '../../../js/shared/dom.js';
import { emptySkillGroup, emptySkill } from '../../../js/shared/schema.js';
import { state } from '../state.js';
import { loc, statusControl } from '../ui/fields.js';
import { listEditor } from '../ui/list-editor.js';

export function render() {
  const groups = (state.doc.skills ||= []);
  const fresh = new Set();
  return h('div.view',
    h('div.view__head', h('h1', 'Skills')),
    h('p.muted', 'Shown in the “tool kit” section of the home page. Groups and skills appear in this order.'),
    listEditor({
      items: groups, addLabel: 'Add group', name: (g) => `the group “${g.group?.en || ''}” and all its skills`,
      create: () => { const g = emptySkillGroup(); fresh.add(g); return g; },
      render: (g) => {
        g.items ||= [];
        const title = h('b', g.group?.en || '(unnamed group)');
        const count = h('span.muted', `${g.items.length} skill(s)`);
        const skills = listEditor({
          items: g.items, compact: true, addLabel: 'Add skill', name: (s) => `“${s.name?.en || 'this skill'}”`,
          create: emptySkill,
          render: (s) => h('div.inline-fields',
            loc(s, 'name', 'Skill', { placeholder: 'e.g. XFLR5' }),
            loc(s, 'note', 'Note (optional)', { placeholder: 'e.g. Two LinkedIn Learning certificates' })),
        });
        const body = h('div.fields', statusControl(g, { onChange: () => chip.replaceWith(chip = statusChip(g)) }),
          loc(g, 'group', 'Group name', { onInput: (v) => { title.textContent = v || '(unnamed group)'; } }),
          h('div.field--wide', h('span.field__label', 'Skills in this group'), skills));
        body.addEventListener('click', () => { count.textContent = `${g.items.length} skill(s)`; });
        let chip = statusChip(g);
        return h('details.item', { open: fresh.has(g) }, h('summary.item__sum', h('span.item__line', title, count, chip)), h('div.item__body', body));
      },
    }));
}

const statusChip = (g) => h(`span.chip.chip--${g.status}`, g.status);
