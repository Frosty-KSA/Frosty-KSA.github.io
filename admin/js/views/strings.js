// Site text: every label, button and navigation text on the site, grouped, with where it appears.
import { h } from '../../../js/shared/dom.js';
import { STRING_GROUPS } from '../../../js/shared/strings.js';
import { state, touch } from '../state.js';
import { autoGrow } from '../ui/fields.js';

export function render() {
  const strings = (state.doc.strings ||= {});
  const search = h('input.input', { type: 'search', placeholder: 'Search site text…', 'aria-label': 'Search site text' });
  const groups = STRING_GROUPS.map(([group, rows]) => h('section.panel.str-group',
    h('h2.panel__title', group),
    h('div.panel__body', rows.map(([key, def, help]) => {
      strings[key] ||= { en: def };
      const multiline = def.includes('\n') || def.length > 60;
      const id = `str-${key.replace(/\W/g, '-')}`;
      const input = multiline ? h('textarea.input', { id, rows: 2 }, strings[key].en) : h('input.input', { id, type: 'text', value: strings[key].en });
      if (multiline) autoGrow(input);
      const reset = h('button.btn.btn--sm.btn--ghost', { type: 'button', hidden: strings[key].en === def, title: `Default: ${def || '(empty)'}` }, 'Reset');
      input.addEventListener('input', () => { strings[key].en = input.value; reset.hidden = input.value === def; touch(); });
      reset.onclick = () => { input.value = def; input.dispatchEvent(new Event('input')); };
      const vars = [...def.matchAll(/\{(\w+)\}/g)].map((m) => `{${m[1]}}`);
      return h('div.field.str', { dataset: { search: `${key} ${def} ${help} ${strings[key].en}`.toLowerCase() } },
        h('label.field__label', { for: id }, help, h('code.field__hint', key)),
        h('div.str__row', input, reset),
        vars.length > 0 && h('p.field__help', `Keep ${vars.join(', ')} — it is replaced with a number or name on the site.`));
    }))));
  search.addEventListener('input', () => {
    const q = search.value.trim().toLowerCase();
    for (const g of groups) {
      let any = false;
      g.querySelectorAll('.str').forEach((f) => { const hit = !q || f.dataset.search.includes(q); f.hidden = !hit; any ||= hit; });
      g.hidden = !any;
    }
  });
  return h('div.view',
    h('div.view__head', h('h1', 'Site text')),
    h('p.muted', 'Every small piece of text on the site: menu items, buttons, labels and messages. Section titles are edited in Home sections; project text in Projects.'),
    search, ...groups);
}
