// Markdown → safe HTML (marked + DOMPurify, both pinned in /lib), plus LTR isolation of technical notation
// so terms like Re, Cd, L/D or "50.8 g" stay left-to-right inside future Arabic text.
import { marked } from '../../lib/marked-15.0.12/marked.esm.js';
import DOMPurify from '../../lib/dompurify-3.2.6/purify.es.mjs';

marked.setOptions({ gfm: true, breaks: true });

const ALLOWED = {
  ALLOWED_TAGS: ['p', 'br', 'strong', 'em', 'b', 'i', 'u', 's', 'del', 'a', 'ul', 'ol', 'li', 'blockquote', 'code', 'pre',
    'h2', 'h3', 'h4', 'hr', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'sub', 'sup', 'bdi', 'span'],
  ALLOWED_ATTR: ['href', 'title', 'dir', 'lang'],
};

DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') {
    const href = node.getAttribute('href') || '';
    if (/^https?:\/\//.test(href)) { node.setAttribute('target', '_blank'); node.setAttribute('rel', 'noopener noreferrer'); }
  }
});

/** Render markdown to sanitized HTML. Headings are shifted down (# → h2) so the page keeps one h1. */
/**
 * topLevel: heading level the biggest heading in the text becomes, so the page outline stays in order
 * (2 when the text follows the page's h1 directly, 3 inside a section that has its own h2).
 */
export function renderMarkdown(md, { topLevel = 3 } = {}) {
  if (!md) return '';
  const levels = [...String(md).matchAll(/^(#{1,6})\s/gm)].map((m) => m[1].length);
  const shift = levels.length ? topLevel - Math.min(...levels) : 0;
  const shifted = String(md).replace(/^(#{1,6})\s/gm, (m, h) => `${'#'.repeat(Math.min(6, Math.max(1, h.length + shift)))} `);
  const html = marked.parse(shifted);
  const safe = DOMPurify.sanitize(html, { ...ALLOWED, ADD_ATTR: ['target', 'rel'] });
  // Make unfilled placeholders stand out (text is already escaped, so this cannot inject markup)
  return safe.replace(/\[PLACEHOLDER:[^\]<]*\]/g, (m) => `<span class="placeholder-text">${m}</span>`);
}

// Technical tokens: coefficients, airfoils, materials, numbers with units.
export const TECH_RE = /(\b(?:Re|Cd|Cl|Cm|Cp|CdA|ClA|L\/D|NACA\s?\d{4,5}|SD\d{4}|PA6-CF|TiO2|CFD)\b|\b\d+(?:[.,]\d+)?\s?(?:m\/s|km\/h|mm|cm|kg|g|m|N|Pa|kPa|°|%)(?![\w/]))/g;

/** Wrap technical notation in <bdi dir="ltr"> inside an element (text nodes only, idempotent). */
export function isolateTechTerms(root) {
  if (!root || typeof document === 'undefined') return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement?.closest('bdi, code, pre, script, style, [data-ltr-island]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    const text = node.nodeValue;
    TECH_RE.lastIndex = 0;
    if (!TECH_RE.test(text)) continue;
    TECH_RE.lastIndex = 0;
    const frag = document.createDocumentFragment();
    let last = 0;
    for (const m of text.matchAll(TECH_RE)) {
      frag.append(text.slice(last, m.index));
      const b = document.createElement('bdi');
      b.dir = 'ltr'; b.textContent = m[0];
      frag.append(b);
      last = m.index + m[0].length;
    }
    frag.append(text.slice(last));
    node.replaceWith(frag);
  }
}
