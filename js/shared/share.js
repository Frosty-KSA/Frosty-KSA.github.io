// Files generated from content on every publish (and restore), so link previews and search engines work without a
// build step: a small share page per published project (p/<id>/index.html, with Open Graph tags; it forwards visitors
// to the real page), sitemap.xml, the Sitemap line in robots.txt, and the Open Graph block of index.html/projects.html.
// Pure functions: no network, no DOM (unit-tested).
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const en = (v) => (v && typeof v === 'object' ? v.en || '' : typeof v === 'string' ? v : '');
const oneLine = (s) => String(s).replace(/\s*\n\s*/g, ' ').replace(/\[PLACEHOLDER[^\]]*\]/gi, '').replace(/\s{2,}/g, ' ').trim();
const plainMd = (s) => oneLine(String(s).replace(/[#*_`>]+/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1'));
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…` : s);

export const OG_START = '<!-- og:auto (rewritten on every publish from Settings) -->';
export const OG_END = '<!-- /og:auto -->';
export const SHARE_DIR = 'p';
export const sharePath = (id) => `${SHARE_DIR}/${id}/index.html`;
export const isSharePath = (path) => /^p\/p_[a-z0-9]{8}\/index\.html$/.test(path);

/** Absolute site address ending in "/": Settings → Site address, else the GitHub Pages address of the repo. */
export function siteBase(doc, { owner = '', repo = '' } = {}) {
  const set = (doc?.settings?.seo?.siteUrl || '').trim();
  if (/^https?:\/\/[^/\s]+/i.test(set)) return set.endsWith('/') ? set : `${set}/`;
  if (!owner) return '';
  const host = `${owner.toLowerCase()}.github.io`;
  return repo && repo.toLowerCase() !== host ? `https://${host}/${repo}/` : `https://${host}/`;
}

const imageFor = (doc, p, base) => {
  const ok = (a) => a && /\.(jpe?g|png|webp|gif)$/i.test(a);
  const pick = [p?.hero?.asset, doc?.settings?.seo?.ogImage].find(ok);
  return pick ? { url: base + pick, alt: oneLine(en(pick === p?.hero?.asset ? p.hero.alt : doc.assets?.[pick]?.alt)), meta: doc.assets?.[pick] } : null;
};

function ogTags({ title, description, url, image, type = 'website', siteName }) {
  return [
    `<meta property="og:type" content="${type}">`,
    `<meta property="og:site_name" content="${esc(siteName)}">`,
    `<meta property="og:title" content="${esc(title)}">`,
    description && `<meta property="og:description" content="${esc(description)}">`,
    url && `<meta property="og:url" content="${esc(url)}">`,
    image && `<meta property="og:image" content="${esc(image.url)}">`,
    image?.alt && `<meta property="og:image:alt" content="${esc(image.alt)}">`,
    image?.meta?.width && `<meta property="og:image:width" content="${image.meta.width}">`,
    image?.meta?.height && `<meta property="og:image:height" content="${image.meta.height}">`,
    `<meta name="twitter:card" content="${image ? 'summary_large_image' : 'summary'}">`,
  ].filter(Boolean).join('\n');
}

const siteName = (doc) => oneLine(en(doc?.settings?.name)) || 'Portfolio';
const published = (doc) => (doc?.projects || []).filter((p) => p && p.status === 'published' && /^p_[a-z0-9]{8}$/.test(p.id || ''));

/** The share page of one project. Crawlers read its tags; people are forwarded to project.html. */
export function shareStubHtml(doc, p, base) {
  const name = siteName(doc);
  const title = `${oneLine(en(p.title))} — ${name}`;
  const description = clip(plainMd(en(p.cardText) || en(p.summary)), 200);
  const target = `../../project.html?id=${p.id}`;
  const canonical = base ? `${base}project.html?id=${p.id}` : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="noindex, follow">
${canonical ? `<link rel="canonical" href="${esc(canonical)}">\n` : ''}${ogTags({ title, description, url: base ? `${base}${SHARE_DIR}/${p.id}/` : '', image: base ? imageFor(doc, p, base) : null, type: 'article', siteName: name })}
<meta http-equiv="refresh" content="0; url=${target}">
</head>
<body>
<p><a href="${target}">${esc(oneLine(en(p.title)))}</a></p>
</body>
</html>
`;
}

/** sitemap.xml: home, projects list and every published project (their real, canonical addresses). */
export function sitemapXml(doc, base) {
  if (!base) return null;
  const day = (doc?.updatedAt || new Date().toISOString()).slice(0, 10);
  const urls = [base, `${base}projects.html`, ...published(doc).map((p) => `${base}project.html?id=${p.id}`)];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url><loc>${esc(u)}</loc><lastmod>${day}</lastmod></url>`).join('\n')}
</urlset>
`;
}

/** robots.txt with exactly one Sitemap line (everything else kept as it is). */
export function robotsTxt(current, base) {
  const lines = String(current || 'User-agent: *\nDisallow: /admin/\n').replace(/\r\n/g, '\n').split('\n').filter((l) => !/^sitemap:/i.test(l.trim()));
  while (lines.length && !lines.at(-1).trim()) lines.pop();
  if (base) lines.push('', `Sitemap: ${base}sitemap.xml`);
  return `${lines.join('\n')}\n`;
}

/** Replace the og:auto block of index.html / projects.html. Returns the same text when the markers are missing. */
export function withOgBlock(html, doc, base, page) {
  const a = html.indexOf(OG_START); const b = html.indexOf(OG_END);
  if (a < 0 || b < a) return html;
  const name = siteName(doc);
  const description = clip(plainMd(en(doc?.settings?.seo?.description) || en(doc?.settings?.tagline)), 200);
  const title = page === 'projects' ? `${oneLine(en(doc?.strings?.['projects.heading'])) || 'Projects'} — ${name}` : `${name} — ${oneLine(en(doc?.settings?.eyebrow)) || 'Portfolio'}`;
  const og = doc?.settings?.seo?.ogImage;
  const image = base && og ? { url: base + og, alt: oneLine(en(doc.assets?.[og]?.alt)), meta: doc.assets?.[og] } : null;
  const url = base ? `${base}${page === 'projects' ? 'projects.html' : ''}` : '';
  const block = (url ? `<link rel="canonical" href="${esc(url)}">\n` : '') + ogTags({ title, description, url, image, siteName: name });
  return `${html.slice(0, a + OG_START.length)}\n${block}\n${html.slice(b)}`;
}

/**
 * Every generated file for this content.
 * @param {Map<string,string>|null} existing  paths currently in the repo (to remove share pages that are no longer needed)
 * @param {(path:string)=>Promise<string|null>} readText  current text of index.html, projects.html, robots.txt
 * @returns {Promise<{ write: {path:string, text:string}[], remove: string[] }>}
 */
export async function generatedFiles(doc, base, existing, readText) {
  const write = []; const keep = new Set();
  for (const p of published(doc)) { const path = sharePath(p.id); keep.add(path); write.push({ path, text: shareStubHtml(doc, p, base) }); }
  const sm = sitemapXml(doc, base);
  if (sm) write.push({ path: 'sitemap.xml', text: sm });
  const robots = await readText('robots.txt');
  write.push({ path: 'robots.txt', text: robotsTxt(robots, base) });
  for (const [path, page] of [['index.html', 'home'], ['projects.html', 'projects']]) {
    const html = await readText(path);
    if (html && html.includes(OG_START)) write.push({ path, text: withOgBlock(html, doc, base, page) });
  }
  const remove = [...(existing?.keys?.() || [])].filter((p) => isSharePath(p) && !keep.has(p));
  return { write, remove };
}

