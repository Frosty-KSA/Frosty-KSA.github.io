// Content validation, shared by /admin (blocks publishing on errors) and the site (skips broken items).
import { STATUSES, SECTION_TYPES, GALLERY_KINDS, VIDEO_PROVIDERS, THEME_MODES, FONTS, ID_PATTERNS, LINK_KINDS } from './schema.js';

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const HEX = /^#[0-9a-fA-F]{6}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ASSET_PATH = /^assets\/[a-z]+\/[A-Za-z0-9._-]+$/;
const VIDEO_ID = { youtube: /^[A-Za-z0-9_-]{11}$/, vimeo: /^\d{5,12}$/ };

function ctx() {
  const errors = []; const warnings = [];
  return {
    errors, warnings,
    err: (path, msg) => errors.push({ path, msg }),
    warn: (path, msg) => warnings.push({ path, msg }),
  };
}

function checkLoc(c, path, v, { required = false, label = 'Text' } = {}) {
  if (v == null) { if (required) c.err(path, `${label} is missing.`); return; }
  if (!isObj(v)) { c.err(path, `${label} must be a localized text object like {"en": "…"}.`); return; }
  for (const [k, s] of Object.entries(v)) if (typeof s !== 'string') c.err(`${path}.${k}`, `${label} (${k}) must be text.`);
  if (required && !(v.en || '').trim()) c.err(`${path}.en`, `${label} cannot be empty.`);
}

function checkUrl(c, path, url, { allowMail = false } = {}) {
  if (!url) return;
  const ok = /^https:\/\//.test(url) || /^http:\/\//.test(url) || (allowMail && /^mailto:/.test(url)) || /^\.\//.test(url);
  if (!ok) c.err(path, `"${url}" is not a valid link (it must start with https://).`);
}

function checkAsset(c, path, asset, assets, { alt, altPath } = {}) {
  if (!asset) return;
  if (typeof asset !== 'string' || !ASSET_PATH.test(asset) || asset.includes('..')) {
    c.err(path, `File path "${asset}" is not valid.`); return;
  }
  if (assets && !assets[asset]) c.warn(path, `File "${asset}" is not in the media library.`);
  if (alt !== undefined && !((alt && alt.en) || '').trim()) c.err(altPath, 'Alt text is required for every image.');
}

function checkStatus(c, path, s) { if (!STATUSES.includes(s)) c.err(path, `Status must be one of ${STATUSES.join(', ')}.`); }

function checkIds(c, list, path, pattern = ID_PATTERNS.generic) {
  const seen = new Set();
  list.forEach((it, i) => {
    if (!isObj(it)) { c.err(`${path}[${i}]`, 'Item must be an object.'); return; }
    if (typeof it.id !== 'string' || !pattern.test(it.id)) c.err(`${path}[${i}].id`, `Invalid id "${it.id}".`);
    else if (seen.has(it.id)) c.err(`${path}[${i}].id`, `Duplicate id "${it.id}".`);
    seen.add(it.id);
  });
}

export function validateProject(p, i, c, doc) {
  const P = `projects[${i}]`;
  if (!isObj(p)) { c.err(P, 'Project must be an object.'); return; }
  checkStatus(c, `${P}.status`, p.status);
  checkLoc(c, `${P}.title`, p.title, { required: true, label: 'Title' });
  for (const k of ['cardText', 'period', 'role', 'team', 'location', 'statusNote', 'summary', 'body']) checkLoc(c, `${P}.${k}`, p[k], { label: k });
  if (p.slug != null && !/^[a-z0-9-]{1,60}$/.test(p.slug)) c.err(`${P}.slug`, 'Slug may only contain a–z, 0–9 and dashes.');
  const cats = new Set((doc?.categories || []).map((x) => x.id));
  if (p.primaryCategory && doc && !cats.has(p.primaryCategory)) c.warn(`${P}.primaryCategory`, `Unknown category "${p.primaryCategory}".`);
  if (!Array.isArray(p.categories)) c.err(`${P}.categories`, 'Categories must be a list.');
  else p.categories.forEach((x, j) => { if (doc && !cats.has(x)) c.warn(`${P}.categories[${j}]`, `Unknown category "${x}".`); });
  for (const k of ['results', 'stats', 'tools', 'gallery', 'models', 'documents', 'videos', 'comparisons', 'charts', 'related', 'links']) {
    if (p[k] != null && !Array.isArray(p[k])) c.err(`${P}.${k}`, `${k} must be a list.`);
  }
  const assets = doc?.assets;
  if (p.hero?.asset) checkAsset(c, `${P}.hero.asset`, p.hero.asset, assets, { alt: p.hero.alt, altPath: `${P}.hero.alt` });
  (p.results || []).forEach((r, j) => checkLoc(c, `${P}.results[${j}].text`, r?.text, { required: true, label: 'Result' }));
  (p.stats || []).forEach((s, j) => { checkLoc(c, `${P}.stats[${j}].label`, s?.label, { required: true, label: 'Stat label' }); });
  (p.tools || []).forEach((tl, j) => { if (typeof tl !== 'string' || !tl.trim()) c.err(`${P}.tools[${j}]`, 'Tool name cannot be empty.'); });
  (p.gallery || []).forEach((g, j) => {
    const G = `${P}.gallery[${j}]`;
    if (!g?.asset) c.err(`${G}.asset`, 'Gallery item has no image.');
    checkAsset(c, `${G}.asset`, g?.asset, assets, { alt: g?.alt, altPath: `${G}.alt` });
    if (g?.kind && !GALLERY_KINDS.includes(g.kind)) c.err(`${G}.kind`, `Kind must be one of ${GALLERY_KINDS.join(', ')}.`);
  });
  (p.models || []).forEach((m, j) => {
    const M = `${P}.models[${j}]`;
    if (!m?.asset) c.err(`${M}.asset`, '3D model has no STL file.');
    checkAsset(c, `${M}.asset`, m?.asset, assets);
    if (m?.preview) checkAsset(c, `${M}.preview`, m.preview, assets, { alt: m.alt, altPath: `${M}.alt` });
  });
  (p.comparisons || []).forEach((cm, j) => {
    const C = `${P}.comparisons[${j}]`;
    if (!cm?.before) c.err(`${C}.before`, 'Comparison has no "before" image.');
    if (!cm?.after) c.err(`${C}.after`, 'Comparison has no "after" image.');
    checkAsset(c, `${C}.before`, cm?.before, assets, { alt: cm?.alt, altPath: `${C}.alt` });
    checkAsset(c, `${C}.after`, cm?.after, assets);
    for (const k of ['labelBefore', 'labelAfter', 'caption']) checkLoc(c, `${C}.${k}`, cm?.[k], { label: k });
    const a = assets?.[cm?.before]; const b = assets?.[cm?.after];
    if (a?.width && b?.width && a.height && b.height && Math.abs(a.width / a.height - b.width / b.height) > 0.01) {
      c.warn(`${C}.after`, 'The two images have different shapes, so the slider will not line up. Use “Crop & align” in the admin.');
    }
  });
  (p.charts || []).forEach((ch, j) => {
    const C = `${P}.charts[${j}]`;
    if (!ch?.asset) c.err(`${C}.asset`, 'Chart has no CSV file.');
    else if (!/\.(csv|txt)$/i.test(ch.asset)) c.err(`${C}.asset`, 'Chart data must be a .csv or .txt file.');
    checkAsset(c, `${C}.asset`, ch?.asset, assets);
    checkLoc(c, `${C}.title`, ch?.title, { required: true, label: 'Chart title' });
    checkLoc(c, `${C}.caption`, ch?.caption, { label: 'caption' });
    if (!ch?.x?.key) c.err(`${C}.x.key`, 'Choose which column goes along the bottom (x-axis).');
    checkLoc(c, `${C}.x.label`, ch?.x?.label, { label: 'x-axis label' });
    const series = Array.isArray(ch?.series) ? ch.series : [];
    if (!series.length) c.err(`${C}.series`, 'Choose at least one column to draw as a line.');
    if (series.length > 5) c.err(`${C}.series`, 'At most 5 lines per chart (more cannot be told apart). Split it into two charts.');
    series.forEach((sr, k) => { if (!sr?.key) c.err(`${C}.series[${k}].key`, 'Line has no column.'); checkLoc(c, `${C}.series[${k}].name`, sr?.name, { required: true, label: 'Line name' }); });
    const units = new Set(series.map((sr) => sr?.unit || ''));
    if (units.size > 1) c.warn(`${C}.series`, `The lines use different units (${[...units].map((u) => u || 'none').join(', ')}) but share one axis. Consider one chart per unit.`);
  });
  (p.documents || []).forEach((d, j) => { if (!d?.asset) c.err(`${P}.documents[${j}].asset`, 'Document has no PDF file.'); checkAsset(c, `${P}.documents[${j}].asset`, d?.asset, assets); });
  (p.videos || []).forEach((v, j) => {
    const V = `${P}.videos[${j}]`;
    if (!VIDEO_PROVIDERS.includes(v?.provider)) c.err(`${V}.provider`, 'Video provider must be YouTube or Vimeo.');
    else if (!VIDEO_ID[v.provider].test(v.videoId || '')) c.err(`${V}.videoId`, `"${v.videoId}" is not a valid ${v.provider} video id.`);
  });
  (p.links || []).forEach((l, j) => checkUrl(c, `${P}.links[${j}].url`, l?.url));
}

function validateSimpleList(c, doc, key, titleKey) {
  const list = doc[key];
  if (!Array.isArray(list)) { c.err(key, `${key} must be a list.`); return; }
  checkIds(c, list, key);
  list.forEach((it, i) => {
    if (!isObj(it)) return;
    checkStatus(c, `${key}[${i}].status`, it.status);
    checkLoc(c, `${key}[${i}].${titleKey}`, it[titleKey], { required: true, label: 'Title' });
  });
}

/** Validate a whole content document. Returns { ok, errors: [{path,msg}], warnings: [...] }. */
export function validateContent(doc) {
  const c = ctx();
  if (!isObj(doc)) { c.err('', 'Content must be a JSON object.'); return { ok: false, ...c }; }
  if (!Number.isInteger(doc.schemaVersion)) c.err('schemaVersion', 'schemaVersion is missing.');
  const s = doc.settings;
  if (!isObj(s)) c.err('settings', 'Settings are missing.');
  else {
    checkLoc(c, 'settings.name', s.name, { required: true, label: 'Name' });
    for (const k of ['eyebrow', 'tagline', 'bio']) checkLoc(c, `settings.${k}`, s[k], { label: k });
    if (s.email && !EMAIL.test(s.email)) c.err('settings.email', `"${s.email}" is not a valid email address.`);
    (s.links || []).forEach((l, i) => {
      checkUrl(c, `settings.links[${i}].url`, l?.url, { allowMail: true });
      if (l?.kind && !LINK_KINDS.includes(l.kind)) c.err(`settings.links[${i}].kind`, 'Unknown link type.');
    });
    if (s.cv?.asset) checkAsset(c, 'settings.cv.asset', s.cv.asset, doc.assets);
    const th = s.theme || {};
    for (const k of ['accentDark', 'accentLight']) if (th[k] && !HEX.test(th[k])) c.err(`settings.theme.${k}`, 'Colour must look like #FF2D78.');
    if (th.defaultMode && !THEME_MODES.includes(th.defaultMode)) c.err('settings.theme.defaultMode', 'Unknown theme mode.');
    for (const k of ['fontHeading', 'fontBody', 'fontMono']) if (th[k] && !FONTS[th[k]]) c.err(`settings.theme.${k}`, `Font "${th[k]}" is not bundled with the site.`);
    const gc = s.analytics?.goatcounterCode;
    if (gc && !/^[a-z0-9-]{2,63}$/.test(gc)) c.err('settings.analytics.goatcounterCode', 'GoatCounter code may only contain a–z, 0–9 and dashes.');
    if (s.seo?.ogImage) checkAsset(c, 'settings.seo.ogImage', s.seo.ogImage, doc.assets);
    if (s.heroStats != null && !Array.isArray(s.heroStats)) c.err('settings.heroStats', 'Hero stats must be a list.');
    else {
      checkIds(c, s.heroStats || [], 'settings.heroStats');
      (s.heroStats || []).forEach((x, i) => {
        if (!isObj(x)) return;
        checkLoc(c, `settings.heroStats[${i}].label`, x.label, { label: 'Stat label' });
        checkLoc(c, `settings.heroStats[${i}].caption`, x.caption, { label: 'Stat caption' });
        if (x.visible !== false && !String(x.value ?? '').trim()) c.warn(`settings.heroStats[${i}].value`, 'This stat has no number, so it is not shown.');
      });
    }
  }
  if (!Array.isArray(doc.categories)) c.err('categories', 'Categories must be a list.');
  else {
    checkIds(c, doc.categories, 'categories');
    doc.categories.forEach((x, i) => checkLoc(c, `categories[${i}].label`, x?.label, { required: true, label: 'Category name' }));
  }
  if (!Array.isArray(doc.projects)) c.err('projects', 'Projects must be a list.');
  else {
    checkIds(c, doc.projects, 'projects', ID_PATTERNS.project);
    doc.projects.forEach((p, i) => validateProject(p, i, c, doc));
    const ids = new Set(doc.projects.map((p) => p?.id));
    doc.projects.forEach((p, i) => (p?.related || []).forEach((r, j) => { if (!ids.has(r)) c.warn(`projects[${i}].related[${j}]`, `Related project "${r}" does not exist.`); }));
  }
  validateSimpleList(c, doc, 'timeline', 'title');
  validateSimpleList(c, doc, 'awards', 'title');
  validateSimpleList(c, doc, 'certificates', 'title');
  validateSimpleList(c, doc, 'skills', 'group');
  const secs = doc.home?.sections;
  if (!Array.isArray(secs)) c.err('home.sections', 'Home sections must be a list.');
  else {
    checkIds(c, secs, 'home.sections');
    secs.forEach((x, i) => { if (!SECTION_TYPES.includes(x?.type)) c.err(`home.sections[${i}].type`, `Unknown section type "${x?.type}".`); });
  }
  if (doc.strings != null && !isObj(doc.strings)) c.err('strings', 'Site text must be an object.');
  else for (const [k, v] of Object.entries(doc.strings || {})) checkLoc(c, `strings.${k}`, v, { label: `Site text "${k}"` });
  return { ok: c.errors.length === 0, errors: c.errors, warnings: c.warnings };
}

/** For the public site: keep only items without errors (broken items are skipped, never a blank page). */
export function filterValid(list, validator) {
  if (!Array.isArray(list)) return [];
  return list.filter((item, i) => {
    const c = ctx();
    try { validator(item, i, c); } catch (e) { c.err(`[${i}]`, e.message); }
    if (c.errors.length) console.warn('Skipped an item with errors:', item?.id, c.errors);
    return c.errors.length === 0;
  });
}
