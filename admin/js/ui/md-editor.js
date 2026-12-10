// Markdown editor with toolbar and live preview (split on wide screens, tabs on phones).
import { h } from '../../../js/shared/dom.js';
import { renderMarkdown } from '../../../js/shared/markdown.js';
import { touch } from '../state.js';
import { autoGrow, field } from './fields.js';

/** Bound to obj[key].en */
export function markdownField(obj, key, label, { help = '', rows = 10 } = {}) {
  if (!obj[key] || typeof obj[key] !== 'object') obj[key] = { en: '' };
  const ta = h('textarea.input.md-input', { rows, spellcheck: true }, obj[key].en || '');
  autoGrow(ta);
  const preview = h('div.md-preview.md', { 'aria-live': 'off' });
  const update = () => { preview.innerHTML = renderMarkdown(ta.value) || '<p class="muted">Nothing to preview yet.</p>'; };
  let timer = 0;
  ta.addEventListener('input', () => {
    obj[key] = { ...obj[key], en: ta.value }; touch();
    clearTimeout(timer); timer = setTimeout(update, 150);
  });
  update();

  const wrapSel = (before, after = before, placeholder = 'text') => {
    const { selectionStart: s, selectionEnd: e, value } = ta;
    const sel = value.slice(s, e) || placeholder;
    ta.setRangeText(before + sel + after, s, e, 'select');
    ta.setSelectionRange(s + before.length, s + before.length + sel.length);
    ta.focus(); ta.dispatchEvent(new Event('input'));
  };
  const linePrefix = (prefix) => {
    const { selectionStart: s, value } = ta;
    const lineStart = value.lastIndexOf('\n', s - 1) + 1;
    ta.setRangeText(prefix, lineStart, lineStart, 'end');
    ta.focus(); ta.dispatchEvent(new Event('input'));
  };
  const btn = (label, title, fn) => h('button.tool', { type: 'button', title, 'aria-label': title, onclick: fn }, label);
  const tabs = h('div.md-tabs', { role: 'tablist' },
    h('button.md-tab', { type: 'button', role: 'tab', 'aria-selected': 'true', onclick: (e) => setTab(e.target, 'write') }, 'Write'),
    h('button.md-tab', { type: 'button', role: 'tab', 'aria-selected': 'false', onclick: (e) => setTab(e.target, 'preview') }, 'Preview'));
  const box = h('div.md-editor', { dataset: { tab: 'write' } },
    h('div.md-toolbar',
      btn('B', 'Bold', () => wrapSel('**')), btn('I', 'Italic', () => wrapSel('*')),
      btn('H', 'Heading', () => linePrefix('## ')), btn('•', 'Bullet list', () => linePrefix('- ')),
      btn('1.', 'Numbered list', () => linePrefix('1. ')),
      btn('Link', 'Link', () => wrapSel('[', '](https://)', 'link text')),
      tabs),
    h('div.md-panes', ta, preview));
  function setTab(el, name) {
    box.dataset.tab = name;
    tabs.querySelectorAll('.md-tab').forEach((t) => t.setAttribute('aria-selected', String(t === el)));
    if (name === 'preview') update();
  }
  return field(label, box, { help: help || 'Markdown: **bold**, *italic*, ## heading, - list, [link](https://…). Preview updates as you type.' });
}
