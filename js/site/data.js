// Loads content for the public site.
// Normal mode: data/version.json (always fresh) → data/content.json?v=<publishId> (cache-busted per publish).
// Preview mode (?preview=1, opened from /admin): reads the admin's unpublished working copy and pending files
// straight from the same-origin IndexedDB, so the owner sees changes before publishing.
import { migrate } from '../shared/migrate.js';
import { forPublic } from '../shared/public-content.js';

export const PREVIEW = new URLSearchParams(location.search).has('preview');
const ASSET_URLS = new Map(); // assetPath → blob: URL (preview only)

export async function loadContent() {
  if (PREVIEW) {
    const fromAdmin = await readAdminWorkingCopy().catch((e) => { console.warn('Preview: could not read admin data', e); return null; });
    if (fromAdmin) return migrate(fromAdmin).doc;
  }
  let v = '';
  try {
    const res = await fetch(`./data/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (res.ok) v = (await res.json()).publishId || '';
  } catch { /* offline or missing: fall back to normal caching */ }
  const res = await fetch(`./data/content.json${v ? `?v=${encodeURIComponent(v)}` : ''}`, { cache: v ? 'default' : 'no-cache' });
  if (!res.ok) throw new Error(`content.json: HTTP ${res.status}`);
  const doc = migrate(await res.json()).doc;
  // visitors never see unfilled [PLACEHOLDER: …] text (preview keeps it, so the owner can see what is missing)
  return PREVIEW ? doc : forPublic(doc);
}

/** URL for an asset path from content.json. Preview mode serves not-yet-published uploads from memory. */
export function assetUrl(path) {
  if (!path) return '';
  if (ASSET_URLS.has(path)) return ASSET_URLS.get(path);
  return `./${path.replace(/^\.?\//, '')}`;
}

/** Items visible on the site. In preview, drafts and hidden items are shown too (marked with a badge). */
export const isVisible = (item) => item && (item.status === 'published' || (PREVIEW && item.status));

/** Keep ?preview=1 on internal links while previewing. */
export function pageUrl(path) {
  if (!PREVIEW) return path;
  return path + (path.includes('?') ? '&' : '?') + 'preview=1';
}

// ---- IndexedDB (same database and stores the admin panel writes; see admin/js/store.js) ----
function idb(req) { return new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); }); }

async function readAdminWorkingCopy() {
  if (!('indexedDB' in window)) return null;
  const db = await new Promise((res, rej) => {
    const r = indexedDB.open('mh-admin');
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    r.onupgradeneeded = () => { r.transaction.abort(); rej(new Error('no admin data')); };
  });
  try {
    if (!db.objectStoreNames.contains('kv') || !db.objectStoreNames.contains('files')) return null;
    const tx = db.transaction(['kv', 'files'], 'readonly');
    const working = await idb(tx.objectStore('kv').get('working'));
    const files = await idb(tx.objectStore('files').getAll());
    for (const f of files || []) if (f?.path && f.blob) ASSET_URLS.set(f.path, URL.createObjectURL(f.blob));
    return working?.doc || null;
  } finally { db.close(); }
}
