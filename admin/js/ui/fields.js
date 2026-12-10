// Form controls bound directly to objects inside state.doc. Every edit calls touch() (autosave + publish badge).
import { h } from '../../../js/shared/dom.js';
import { touch } from '../state.js';
import { STATUSES } from '../../../js/shared/schema.js';

let uid = 0;
const nextId = () => `f${++uid}`;

/** Wrapper with label, help text and optional character hint. */
export function field(label, control, { help = '', wide = false, hint = '' } = {}) {
  // the label points at the real input inside composite controls
  const target = control.matches('input, select, textarea') ? control : control.querySelector('input:not([type="color"]), select, textarea');
  if (target && !target.id) target.id = nextId();
  return h(`div.field${wide ? '.field--wide' : ''}`,
    h(target ? 'label.field__label' : 'span.field__label', { for: target?.id }, label, hint && h('span.field__hint', hint)),
    control,
    help && h('p.field__help', help));
}

/** Text input bound to obj[key] (plain string). */
export function text(obj, key, label, { help, placeholder = '', type = 'text', wide, onInput, transform } = {}) {
  const input = h('input.input', { type, value: obj[key] ?? '', placeholder, autocomplete: 'off', spellcheck: type === 'text' });
  input.addEventListener('input', () => { obj[key] = transform ? transform(input.value) : input.value; touch(); onInput?.(input.value); });
  return field(label, input, { help, wide });
}

/** Localized text bound to obj[key].en. multiline → textarea that grows. */
export function loc(obj, key, label, { help, placeholder = '', multiline = false, rows = 3, wide, onInput } = {}) {
  if (!obj[key] || typeof obj[key] !== 'object') obj[key] = { en: typeof obj[key] === 'string' ? obj[key] : '' };
  const val = obj[key].en ?? '';
  const input = multiline ? h('textarea.input', { rows, placeholder }, val) : h('input.input', { type: 'text', value: val, placeholder, autocomplete: 'off' });
  if (multiline) autoGrow(input);
  input.addEventListener('input', () => { obj[key] = { ...obj[key], en: input.value }; touch(); onInput?.(input.value); });
  const isPh = /\[PLACEHOLDER/i.test(val);
  const f = field(label, input, { help, wide, hint: isPh ? 'placeholder — please fill in' : '' });
  if (isPh) f.classList.add('field--placeholder');
  return f;
}

export function autoGrow(ta) {
  const fit = () => { ta.style.height = 'auto'; ta.style.height = `${Math.min(ta.scrollHeight + 2, 640)}px`; };
  ta.addEventListener('input', fit);
  requestAnimationFrame(fit);
}

/** <select> bound to obj[key]. options: [[value, label]] */
export function select(obj, key, label, options, { help, onChange } = {}) {
  const sel = h('select.input', options.map(([v, l]) => h('option', { value: v, selected: obj[key] === v }, l)));
  sel.addEventListener('change', () => { obj[key] = sel.value; touch(); onChange?.(sel.value); });
  return field(label, sel, { help });
}

/** On/off switch bound to obj[key] (boolean). */
export function toggle(obj, key, label, { help, onChange } = {}) {
  const id = nextId();
  const input = h('input.switch__input', { type: 'checkbox', id, checked: !!obj[key], role: 'switch' });
  input.addEventListener('change', () => { obj[key] = input.checked; touch(); onChange?.(input.checked); });
  return h('div.field.field--switch',
    h('label.switch', { for: id }, input, h('span.switch__track', { 'aria-hidden': 'true' }), h('span.switch__label', label)),
    help && h('p.field__help', help));
}

/** Colour picker + hex text, bound to obj[key]. */
export function color(obj, key, label, { help, onChange } = {}) {
  const pick = h('input.color', { type: 'color', value: obj[key] || '#000000', 'aria-label': `${label} picker` });
  const hex = h('input.input.input--mono', { type: 'text', value: obj[key] || '', maxlength: 7, spellcheck: false });
  const set = (v) => { obj[key] = v.toUpperCase(); touch(); onChange?.(obj[key]); };
  pick.addEventListener('input', () => { hex.value = pick.value.toUpperCase(); set(pick.value); });
  hex.addEventListener('input', () => { if (/^#[0-9a-f]{6}$/i.test(hex.value)) { pick.value = hex.value; set(hex.value); } });
  return field(label, h('div.color-row', pick, hex), { help });
}

/** Published / Draft / Hidden segmented control for item.status. */
export function statusControl(item, { onChange } = {}) {
  const labels = { published: 'Published', draft: 'Draft', hidden: 'Hidden' };
  const group = h('div.seg', { role: 'radiogroup', 'aria-label': 'Visibility' });
  const render = () => group.replaceChildren(...STATUSES.map((s) => h('button.seg__btn', {
    type: 'button', role: 'radio', 'aria-checked': String(item.status === s), class: `seg--${s}`,
    onclick: () => { item.status = s; touch(); render(); onChange?.(s); },
  }, labels[s])));
  render();
  return h('div.field', h('span.field__label', 'Visibility'), group,
    h('p.field__help', 'Draft and hidden items are not shown on the site, but the repository is public, so their text can still be read on GitHub.'));
}

/** Editable list of short strings (e.g. tools). */
export function tags(arr, label, { help, placeholder = 'Type and press Enter' } = {}) {
  const list = h('ul.tags', { role: 'list' });
  const input = h('input.input.tags__input', { type: 'text', placeholder });
  const render = () => list.replaceChildren(...arr.map((t, i) => h('li.tag', t,
    h('button.tag__x', { type: 'button', 'aria-label': `Remove ${t}`, onclick: () => { arr.splice(i, 1); touch(); render(); } }, '×'))));
  const add = () => {
    const v = input.value.trim().replace(/,$/, '');
    if (v && !arr.includes(v)) { arr.push(v); touch(); render(); }
    input.value = '';
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(); } });
  input.addEventListener('blur', add);
  render();
  return field(label, h('div.tags-box', list, input), { help });
}

/** Multi-choice checkboxes bound to an array of ids. */
export function checklist(arr, label, options, { help, onChange } = {}) {
  const box = h('div.checks', options.map(([v, l]) => {
    const cb = h('input', { type: 'checkbox', checked: arr.includes(v) });
    cb.addEventListener('change', () => {
      const i = arr.indexOf(v);
      if (cb.checked && i < 0) arr.push(v); else if (!cb.checked && i >= 0) arr.splice(i, 1);
      touch(); onChange?.(arr);
    });
    return h('label.check', cb, h('span', l));
  }));
  return h('div.field', h('span.field__label', label), box, help && h('p.field__help', help));
}

/** Titled group of fields (a card). */
export function section(title, ...children) {
  return h('section.panel', title && h('h2.panel__title', title), h('div.panel__body', children));
}
