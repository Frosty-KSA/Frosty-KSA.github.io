// Home page sections: order, show/hide, titles and intros; custom text sections can be added.
import { h } from '../../../js/shared/dom.js';
import { emptySection } from '../../../js/shared/schema.js';
import { state, touch } from '../state.js';
import { loc, toggle } from '../ui/fields.js';
import { markdownField } from '../ui/md-editor.js';
import { listEditor } from '../ui/list-editor.js';
import { confirmDialog } from '../ui/dialog.js';

const TYPE_INFO = {
  hero: ['Hero', 'Big name, tagline and readouts at the top. Name/tagline/readouts are edited in Settings.'],
  marquee: ['Tool marquee', 'Scrolling band of tools. The words are edited in Settings → Marquee.'],
  about: ['About', 'Your bio (edited in Settings) with this section’s title.'],
  featured: ['Featured projects', 'The pinned scroll of projects marked ★ Featured.'],
  timeline: ['Timeline', 'Entries from Timeline.'],
  awards: ['Awards', 'Entries from Awards.'],
  skills: ['Skills', 'Groups from Skills.'],
  certificates: ['Certificates', 'Entries from Certificates.'],
  contact: ['Contact', 'Email, links and CV from Settings.'],
  custom: ['Custom text section', 'Your own section with a title and text.'],
};

export function render() {
  const secs = state.doc.home.sections;
  const fresh = new Set();
  let list;
  return h('div.view',
    h('div.view__head', h('h1', 'Home sections')),
    h('p.muted', 'The home page shows these sections from top to bottom. Drag to reorder, switch off to hide.'),
    h('p.muted', 'Titles: each new line becomes a new heading line; the last line is drawn in the accent colour.'),
    list = listEditor({
      items: secs, addLabel: 'Add custom text section',
      create: () => { const s = emptySection('custom'); fresh.add(s); return s; },
      beforeDelete: async (s) => {
        if (s.type !== 'custom') {
          if (await confirmDialog('Built-in section', 'Built-in sections cannot be deleted, but you can hide them with the switch. Hide it now?', { confirmLabel: 'Hide it' })) {
            s.visible = false; touch(); list.rerender();
          }
          return false;
        }
        return confirmDialog('Delete section?', `Delete the section “${(s.title?.en || '').replace(/\n/g, ' ')}”?`, { confirmLabel: 'Delete', danger: true });
      },
      render: (s) => {
        const [label, help] = TYPE_INFO[s.type] || [s.type, ''];
        const name = h('b', (s.title?.en || label).replace(/\n/g, ' '));
        const vis = h('span.chip', { class: s.visible ? 'chip--published' : 'chip--hidden' }, s.visible ? 'visible' : 'hidden');
        const body = h('div.fields',
          h('p.field__help.field--wide', help),
          toggle(s, 'visible', 'Show this section', { onChange: (on) => { vis.className = `chip chip--${on ? 'published' : 'hidden'}`; vis.textContent = on ? 'visible' : 'hidden'; } }),
          s.type !== 'hero' && s.type !== 'marquee' && loc(s, 'title', 'Title', { multiline: true, rows: 2, onInput: (v) => { name.textContent = v.replace(/\n/g, ' ') || label; } }),
          s.type !== 'hero' && s.type !== 'marquee' && loc(s, 'intro', 'Intro text (optional)', { multiline: true, rows: 2, wide: true }),
          s.type === 'custom' && h('div.field--wide', markdownField(s, 'body', 'Section text')));
        return h('details.item', { open: fresh.has(s) },
          h('summary.item__sum', h('span.item__line', h('span.mono.muted', label), name, vis)),
          h('div.item__body', body));
      },
    }));
}
