// Settings: identity, contact links, CV, theme (colours + fonts), hero readouts, marquee, search & sharing.
import { h, icon } from '../../../js/shared/dom.js';
import { FONTS, THEME_MODES, LINK_KINDS, newId, emptyHeroStat } from '../../../js/shared/schema.js';
import { state } from '../state.js';
import { loc, text, select, color, toggle, section } from '../ui/fields.js';
import { markdownField } from '../ui/md-editor.js';
import { listEditor } from '../ui/list-editor.js';
import { assetField } from '../ui/asset-picker.js';

// WCAG contrast ratio of two #RRGGBB colours
function luminance(hex) {
  const c = hex.replace('#', '').match(/../g).map((x) => parseInt(x, 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrast(a, b) {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
}
const BG = { accentDark: '#0A0B0D', accentLight: '#F2F3F5' };

function accentField(theme, key, label) {
  const note = h('p.field__help');
  const check = () => {
    const v = theme[key];
    if (!/^#[0-9a-f]{6}$/i.test(v || '')) { note.textContent = 'Use a colour like #FF2D78.'; note.className = 'field__help field__error'; return; }
    const r = contrast(v, BG[key]);
    const ok = r >= 4.5;
    note.textContent = `Contrast on the ${key === 'accentDark' ? 'dark' : 'light'} background: ${r.toFixed(2)} : 1 — ${ok ? 'readable for small text ✓' : 'too low for small text (needs 4.5 : 1). Pick a ' + (key === 'accentDark' ? 'lighter' : 'darker') + ' shade.'}`;
    note.className = ok ? 'field__help' : 'field__help field__warn';
  };
  const f = color(theme, key, label, { onChange: check });
  const swatch = h('div.swatch', { dataset: { bg: key } }, h('span', 'Aa'), h('span.swatch__pill', 'Button'));
  const paint = () => { swatch.style.setProperty('--sw', theme[key]); };
  f.querySelector('.color-row').append(swatch);
  f.addEventListener('input', paint);
  f.append(note);
  check(); paint();
  return f;
}

export function render() {
  const s = state.doc.settings;
  s.links ||= []; s.heroStats ||= []; s.marquee ||= [];
  s.cv ||= { asset: '', label: { en: 'CV' } };
  s.theme ||= {}; s.seo ||= { description: { en: '' }, ogImage: '', siteUrl: '' };
  const fonts = Object.keys(FONTS).map((f) => [f, f]);
  return h('div.view',
    h('div.view__head', h('h1', 'Settings')),

    section('You',
      loc(s, 'name', 'Name', { help: 'Shown in the hero (last word in the accent colour), header and page titles.' }),
      loc(s, 'eyebrow', 'Small line above the name', { wide: true }),
      loc(s, 'tagline', 'Tagline (under the name)', { multiline: true, rows: 2, wide: true }),
      h('div.field--wide', markdownField(s, 'bio', 'About me (bio)', { rows: 8 }))),

    section('Hero stats strip',
      h('p.field__help', 'The numbers next to your name on the home page, shown left to right in this order. Drag or use the arrows to reorder. Plain numbers (like 3) count up when the page loads; text like P2 is shown as it is.'),
      listEditor({
        items: s.heroStats, addLabel: 'Add stat', name: (x) => `the stat “${x.value || ''} ${x.label?.en || ''}”`,
        create: emptyHeroStat,
        render: (x) => {
          x.caption ||= { en: '' };
          return h('div.inline-fields.stat-fields',
            text(x, 'value', 'Number', { placeholder: 'e.g. P2' }),
            text(x, 'unit', 'Unit (optional)', { placeholder: 'e.g. g' }),
            loc(x, 'label', 'Label', { placeholder: 'e.g. Best regional finish' }),
            loc(x, 'caption', 'Small caption (optional)', { placeholder: 'e.g. Twice: Team Engine and Team Gamma' }),
            toggle(x, 'visible', 'Show'));
        },
      })),

    section('Tool marquee',
      h('p.field__help', 'Words in the scrolling band on the home page.'),
      listEditor({
        items: s.marquee, compact: true, addLabel: 'Add word', name: (x) => `“${x.text?.en || 'this word'}”`,
        create: () => ({ id: newId('m'), text: { en: '' } }),
        render: (x) => loc(x, 'text', 'Text'),
      })),

    section('Contact & links',
      text(s, 'email', 'Email', { type: 'email', help: 'Shown on the site as a contact link.' }),
      h('div.field--wide', h('span.field__label', 'Profile links'), listEditor({
        items: s.links, compact: true, addLabel: 'Add link', name: (l) => `“${l.label?.en || 'this link'}”`,
        create: () => ({ id: newId('lnk'), kind: 'other', label: { en: '' }, url: 'https://' }),
        render: (l) => h('div.inline-fields',
          select(l, 'kind', 'Type', LINK_KINDS.map((k) => [k, k[0].toUpperCase() + k.slice(1)])),
          loc(l, 'label', 'Text'), text(l, 'url', 'Address', { type: 'url' })),
      })),
      assetField(s.cv, 'asset', 'CV (PDF)', 'cv', { help: 'Visitors can download it from the contact section. Leave empty to show “CV coming soon”.' }),
      loc(s.cv, 'label', 'CV button text')),

    section('Theme',
      select(s.theme, 'defaultMode', 'Default theme for new visitors', THEME_MODES.map((m) => [m, { system: 'Follow the visitor’s device', dark: 'Dark', light: 'Light' }[m]]),
        { help: 'Visitors can still switch with the sun/moon button; their choice is remembered.' }),
      accentField(s.theme, 'accentDark', 'Accent colour — dark theme'),
      accentField(s.theme, 'accentLight', 'Accent colour — light theme'),
      select(s.theme, 'fontHeading', 'Heading font', fonts),
      select(s.theme, 'fontBody', 'Text font', fonts),
      select(s.theme, 'fontMono', 'Data / label font', fonts),
      h('p.field__help.field--wide', icon('alert'), ' Only fonts stored with the site are offered, so the site never loads anything from other servers.')),

    section('Search engines & sharing',
      loc(s.seo, 'description', 'Site description', { multiline: true, rows: 2, wide: true, help: 'Shown by Google under your site name, and in link previews. Aim for 120–160 characters.' }),
      assetField(s.seo, 'ogImage', 'Link preview image', 'image', { help: 'Shown when the site is shared on LinkedIn, WhatsApp etc. Best size 1200 × 630 px.' }),
      text(s.seo, 'siteUrl', 'Site address', { type: 'url', help: 'Your public address, e.g. https://frosty-ksa.github.io/ (change it if you add a custom domain).' })));
}
