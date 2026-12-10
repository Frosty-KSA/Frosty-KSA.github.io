// Shared page start-up: load content, apply theme settings and site text, render header/footer, then the page.
import { loadContent, PREVIEW } from './data.js';
import { setStrings, t, loc, getLanguage, isRtl } from '../shared/i18n.js';
import { renderHeader, renderFooter } from './header.js';
import { h } from '../shared/dom.js';
import { FONTS } from '../shared/schema.js';
import { isolateTechTerms } from '../shared/markdown.js';
import { countVisit } from './analytics.js';

export async function boot(renderPage) {
  let doc;
  try {
    doc = await loadContent();
  } catch (e) {
    console.error(e);
    showLoadError();
    return;
  }
  applySettings(doc);
  setStrings(doc.strings);
  const skip = document.querySelector('.skip');
  if (skip) skip.textContent = t('skip');
  try { renderHeader(doc); } catch (e) { console.error('Header failed', e); }
  try {
    await renderPage(doc);
  } catch (e) {
    console.error('Page failed to render', e);
    document.getElementById('main').append(h('p.load-error', t('error.load')));
  }
  try { renderFooter(doc); } catch (e) { console.error('Footer failed', e); }
  isolateTechTerms(document.getElementById('main'));
  if (PREVIEW) document.body.append(h('div.preview-banner', { role: 'status' }, t('preview.banner')));
  document.documentElement.classList.add('is-ready');
  try { countVisit(doc, { preview: PREVIEW }); } catch { /* statistics must never break the page */ }
}

function showLoadError() {
  const main = document.getElementById('main');
  main.replaceChildren(h('div.load-error', h('p.stack.stack--sm', h('span', 'NO'), h('span', 'SIGNAL')),
    h('p', 'The content could not be loaded. Please refresh the page.')));
}

/** Accent colours, fonts, theme default, language direction and page language from settings. */
export function applySettings(doc) {
  const s = doc.settings || {};
  const th = s.theme || {};
  const root = document.documentElement;
  if (/^#[0-9a-f]{6}$/i.test(th.accentDark || '')) { root.style.setProperty('--accent-dark', th.accentDark); root.style.setProperty('--accent-ink-dark', inkFor(th.accentDark)); }
  if (/^#[0-9a-f]{6}$/i.test(th.accentLight || '')) { root.style.setProperty('--accent-light', th.accentLight); root.style.setProperty('--accent-ink-light', inkFor(th.accentLight)); }
  for (const [key, cssVar] of [['fontHeading', '--font-heading'], ['fontBody', '--font-body'], ['fontMono', '--font-mono']]) {
    if (FONTS[th[key]]) root.style.setProperty(cssVar, `"${th[key]}"`);
  }
  try {
    localStorage.setItem('themeDefault', th.defaultMode || 'system');
    if (!localStorage.getItem('theme') && (th.defaultMode === 'dark' || th.defaultMode === 'light')) root.dataset.theme = th.defaultMode;
  } catch { /* storage blocked */ }
  root.lang = getLanguage();
  root.dir = isRtl() ? 'rtl' : 'ltr';
  const meta = document.querySelector('meta[name="description"]');
  if (meta && loc(s.seo?.description)) meta.content = loc(s.seo.description);
}

/** Black or white text on the accent, whichever has more contrast. */
export function inkFor(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  const lum = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  return (lum + 0.05) / 0.05 >= 1.05 / (lum + 0.05) ? '#0A0B0D' : '#FFFFFF';
}

/** Page <title>. */
export function setTitle(...parts) {
  document.title = parts.filter(Boolean).join(' — ');
}
