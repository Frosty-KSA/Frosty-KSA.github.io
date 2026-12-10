// In-memory admin state + change tracking + debounced autosave to IndexedDB.
import * as store from './store.js';
import { serializeContent } from './repo.js';

export const state = {
  cfg: null,
  api: null,
  base: null,          // { headSha, treeSha, doc, assets: Map<path,{sha,size}> } — what is live on GitHub
  baseJson: '',        // serialized base doc, for "has anything changed?"
  doc: null,           // working copy (the owner edits this)
  pending: new Map(),  // path → { blob, type, size, addedAt } uploads not yet published
  deletions: new Set(),// uploaded files to remove on next publish
  pagesAccess: 'ok',
  lastPublish: null,   // { commitSha, deploy: {state, message} }
};

const listeners = new Set();
export const onChange = (fn) => { listeners.add(fn); return () => listeners.delete(fn); };
const emit = () => listeners.forEach((fn) => { try { fn(state); } catch (e) { console.error(e); } });
/** Tell the UI something changed without marking content as edited (e.g. deploy status). */
export const notify = () => emit();

let saveTimer = 0;
let saving = Promise.resolve();
export let saveStatus = 'saved'; // saved | saving | error

/** Call after any edit to state.doc (mutate the object directly first). Saves to the browser shortly after. */
export function touch() {
  saveStatus = 'saving';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, 400);
  emit();
}

export function flushSave() {
  clearTimeout(saveTimer);
  saving = saving.then(async () => {
    try {
      if (!state.doc || !state.base) return;
      if (!isDirty()) await store.clearAll();
      else await store.saveWorking({ doc: state.doc, baseSha: state.base.headSha, deletions: [...state.deletions] });
      saveStatus = 'saved';
    } catch (e) {
      console.error('Autosave failed', e); saveStatus = 'error';
    }
    emit();
  });
  return saving;
}

export async function addPendingFile(path, blob, type) {
  const entry = { path, blob, type, size: blob.size, addedAt: new Date().toISOString() };
  state.pending.set(path, entry);
  state.deletions.delete(path);
  await store.putFile(entry);
  touch();
}

export async function removePendingFile(path) {
  state.pending.delete(path);
  await store.deleteFile(path);
  touch();
}

/** Mark an uploaded file for deletion (or simply drop it if it was never published). */
export async function markDeleted(path) {
  if (state.pending.has(path)) await removePendingFile(path);
  if (state.base?.assets.has(path)) state.deletions.add(path);
  if (state.doc?.assets) delete state.doc.assets[path];
  touch();
}

export function isDirty() {
  if (!state.doc) return false;
  return state.pending.size > 0 || state.deletions.size > 0 || serializeContent(state.doc) !== state.baseJson;
}

/** Short human list of what will be published. */
export function changeSummary() {
  const out = [];
  if (!state.doc || !state.base) return out;
  const a = state.base.doc; const b = state.doc;
  const name = (p) => `"${p.title?.en || p.id}"`;
  const byId = (list) => new Map((list || []).map((x) => [x.id, x]));
  const pa = byId(a.projects); const pb = byId(b.projects);
  for (const [id, p] of pb) {
    if (!pa.has(id)) out.push(`New project ${name(p)}`);
    else if (JSON.stringify(pa.get(id)) !== JSON.stringify(p)) out.push(`Edited project ${name(p)}`);
  }
  for (const [id, p] of pa) if (!pb.has(id)) out.push(`Deleted project ${name(p)}`);
  if (JSON.stringify((a.projects || []).map((p) => p.id)) !== JSON.stringify((b.projects || []).filter((p) => pa.has(p.id)).map((p) => p.id)) && pa.size === pb.size) out.push('Changed project order');
  const labels = { settings: 'Settings', home: 'Home sections', strings: 'Site text', categories: 'Categories', timeline: 'Timeline', awards: 'Awards', skills: 'Skills', certificates: 'Certificates', assets: 'File details (alt text)' };
  for (const [k, label] of Object.entries(labels)) if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) out.push(`Edited ${label}`);
  if (state.pending.size) out.push(`${state.pending.size} file(s) to upload`);
  if (state.deletions.size) out.push(`${state.deletions.size} file(s) to delete`);
  if (!out.length && isDirty()) out.push('Content format updated');
  return out;
}

/** Replace everything with a fresh state from GitHub (after load, publish or restore). */
export async function resetToBase(base, { keepWorking = null } = {}) {
  state.base = base;
  state.baseJson = serializeContent(base.doc);
  state.doc = structuredClone(keepWorking?.doc || base.doc);
  state.deletions = new Set((keepWorking?.deletions || []).filter((p) => base.assets.has(p)));
  if (!keepWorking) { state.pending.clear(); await store.clearAll(); }
  emit();
}

export async function loadPendingFromStore() {
  const files = await store.getFiles();
  state.pending = new Map(files.map((f) => [f.path, f]));
}

/** URL to show an uploaded file in the admin (pending blobs first, then the published copy). */
const objectUrls = new Map();
export function fileUrl(path) {
  if (!path) return '';
  const p = state.pending.get(path);
  if (p) {
    if (!objectUrls.has(path) || objectUrls.get(path).blob !== p.blob) objectUrls.set(path, { blob: p.blob, url: URL.createObjectURL(p.blob) });
    return objectUrls.get(path).url;
  }
  // just published: GitHub Pages may still be deploying, so keep showing the local copy
  if (objectUrls.has(path)) return objectUrls.get(path).url;
  return new URL(`../${path}`, location.href).href;
}
