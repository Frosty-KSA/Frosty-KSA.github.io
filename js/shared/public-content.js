// What visitors see: unfilled "[PLACEHOLDER: …]" markers are removed before anything is rendered, so the public site
// never shows them. Nothing is stored: content.json keeps the markers, the admin panel and preview (?preview=1) still
// show them, and each item appears on the site by itself as soon as it is filled in.
const MARK = /\[PLACEHOLDER(?::[^\]]*)?\]/gi;

export const hasPlaceholder = (s) => typeof s === 'string' && /\[PLACEHOLDER[:\]]/i.test(s);

/** One line of text with the markers taken out and the punctuation around them tidied. */
export function stripLine(s) {
  return String(s).replace(MARK, '')
    .replace(/[([]\s*[)\]]/g, '')            // "(…)" left empty
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/ +([.,;:!?)])/g, '$1')
    .replace(/([(]) +/g, '$1')
    .replace(/^\s*[,;:–—-]\s+/, '')          // a line that now starts with a dangling separator
    .replace(/\s*[,;:–—]\s*$/, '')           // …or ends with one
    .trim();
}

const HEADING = /^(#{1,6})\s+\S/;
const EMPTY_LINE = /^\s*(?:[-*+]|\d+[.)]|>)?\s*$/; // blank, or only a list bullet / quote marker

/** Markdown (or plain text) with the markers removed; lines and headings left with nothing under them go too. */
export function stripText(text) {
  if (!hasPlaceholder(text)) return text;
  // a line that was only a marker is removed outright (not left blank, which would split a list in two)
  const lines = String(text).split('\n').map((line) => {
    if (!hasPlaceholder(line)) return line;
    const lead = line.match(/^\s*(?:[-*+]|\d+[.)]|>|#{1,6})?\s*/)[0];
    const rest = stripLine(line.slice(lead.length));
    return rest ? lead + rest : null;
  }).filter((line) => line !== null);
  // drop a heading when nothing is left under it before the next heading of the same or a higher level
  // (from the end, so a heading whose only sub-heading was dropped goes too)
  const keep = lines.map(() => true);
  for (let i = lines.length - 1; i >= 0; i--) {
    const m = lines[i].match(HEADING);
    if (!m) continue;
    let content = false;
    for (let j = i + 1; j < lines.length; j++) {
      const n = lines[j].match(HEADING);
      if (n && n[1].length <= m[1].length) break;
      if (keep[j] && (n || !EMPTY_LINE.test(lines[j]))) { content = true; break; }
    }
    keep[i] = content;
  }
  return lines.filter((l, i) => keep[i]).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function walk(v) {
  if (typeof v === 'string') return stripText(v);
  if (Array.isArray(v)) return v.map(walk);
  if (v && typeof v === 'object') { const o = {}; for (const k of Object.keys(v)) o[k] = walk(v[k]); return o; }
  return v;
}

const text = (v) => (typeof v === 'string' ? v : v?.en ?? Object.values(v || {})[0] ?? '').trim();

/** A copy of the content ready for visitors: no markers, and list items whose main text was only a marker left out. */
export function forPublic(doc) {
  if (!doc || typeof doc !== 'object') return doc;
  const out = walk(doc);
  const need = (list, key) => (Array.isArray(list) ? list.filter((x) => text(x?.[key])) : list);
  out.timeline = need(out.timeline, 'title');
  out.awards = need(out.awards, 'title');
  out.certificates = need(out.certificates, 'title');
  if (Array.isArray(out.skills)) out.skills = out.skills.map((g) => ({ ...g, items: need(g.items, 'name') })).filter((g) => g.items?.length);
  for (const p of out.projects || []) {
    p.results = need(p.results, 'text');
    p.stats = need(p.stats, 'label');
  }
  return out;
}
