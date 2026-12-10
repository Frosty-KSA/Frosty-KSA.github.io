// Upload flow: pick file → size checks → worker (metadata strip / STL conversion / hash) → alt text → pending file.
// Files are only stored in the browser until Publish sends them to GitHub in one commit.
import { h } from '../../js/shared/dom.js';
import { ASSET_FOLDERS, ASSET_EXT, SIZE_WARN_BYTES, SIZE_BLOCK_BYTES, slugify } from '../../js/shared/schema.js';
import { state, addPendingFile, touch } from './state.js';
import { openDialog, confirmDialog, promptDialog } from './ui/dialog.js';
import { toast } from './ui/toast.js';

export const ACCEPT = {
  image: 'image/png,image/jpeg,image/webp,image/gif',
  model: '.stl,model/stl,application/sla',
  pdf: 'application/pdf,.pdf',
  csv: '.csv,text/csv,.txt',
  cv: 'application/pdf,.pdf',
};

export const fmtBytes = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

/** Open the system file picker. Resolves with File[] (empty when cancelled). */
export function pickFiles(kind, { multiple = false } = {}) {
  return new Promise((resolve) => {
    const input = h('input', { type: 'file', accept: ACCEPT[kind] || '', multiple, hidden: true });
    input.addEventListener('change', () => { resolve([...input.files]); input.remove(); });
    input.addEventListener('cancel', () => { resolve([]); input.remove(); });
    document.body.append(input);
    input.click();
  });
}

let worker = null; let seq = 0; const jobs = new Map();
function runWorker(kind, buffer, onProgress) {
  if (!worker) {
    worker = new Worker(new URL('./workers/upload.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => {
      const job = jobs.get(e.data.id); if (!job) return;
      if (e.data.progress != null) job.onProgress?.(e.data.progress, e.data.note);
      if (e.data.error) { jobs.delete(e.data.id); job.reject(new Error(e.data.error)); }
      if (e.data.done) { jobs.delete(e.data.id); job.resolve(e.data); }
    };
    worker.onerror = (e) => { for (const j of jobs.values()) j.reject(new Error(e.message || 'Upload worker failed.')); jobs.clear(); worker = null; };
  }
  return new Promise((resolve, reject) => {
    const id = ++seq; jobs.set(id, { resolve, reject, onProgress });
    worker.postMessage({ id, kind, buffer }, [buffer]);
  });
}

function extOf(name) { return (name.match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase(); }

/**
 * Prepare one file and add it as a pending upload. Returns the asset path, or null if cancelled/blocked.
 * @param {File} file
 * @param {'image'|'model'|'pdf'|'csv'|'cv'} kind
 * @param {{ alt?: string, askAlt?: boolean }} [opts]
 */
export async function uploadFile(file, kind, { alt = '', askAlt = true } = {}) {
  const ext = extOf(file.name);
  const allowed = kind === 'cv' ? ASSET_EXT.pdf : ASSET_EXT[kind];
  if (!allowed?.includes(ext)) {
    await openDialog({ title: 'Wrong file type', content: `"${file.name}" is not a supported ${kind} file. Allowed: ${allowed.join(', ')}.` });
    return null;
  }
  if (file.size > SIZE_BLOCK_BYTES) {
    await openDialog({ title: 'File too large', content: `"${file.name}" is ${fmtBytes(file.size)}. GitHub refuses files over 100 MB. ${kind === 'image' ? 'Export it as a JPEG or reduce its size and try again.' : kind === 'model' ? 'Reduce the triangle count (e.g. "Reduce" in Fusion 360 mesh tools) and export as binary STL.' : 'Compress the PDF and try again.'}` });
    return null;
  }
  if (file.size > SIZE_WARN_BYTES && !(await confirmDialog('Large file', `"${file.name}" is ${fmtBytes(file.size)}. Large files make the site slower to load and use up repository space (GitHub Pages sites should stay under 1 GB). Upload anyway?`, { confirmLabel: 'Upload anyway' }))) return null;

  const status = toast(`Preparing ${file.name}…`, { timeout: 0 });
  let result;
  try {
    const workerKind = kind === 'image' ? 'image' : kind === 'model' ? 'model' : 'other';
    result = await runWorker(workerKind, await file.arrayBuffer(), (p, note) => { status.firstChild.textContent = `${file.name}: ${note || `${p}%`}`; });
  } catch (e) {
    status.remove();
    await openDialog({ title: 'Could not read the file', content: `${file.name}: ${e.message}` });
    return null;
  }
  status.remove();

  const outExt = kind === 'model' ? 'stl' : ext === 'jpeg' ? 'jpg' : ext;
  const base = slugify(file.name.replace(/\.[^.]+$/, '')).slice(0, 40) || kind;
  const path = `assets/${ASSET_FOLDERS[kind]}/${base}-${result.hash.slice(0, 8)}.${outExt}`;

  let altText = alt;
  if (kind === 'image' && askAlt && !altText) {
    altText = await promptDialog('Describe this image', {
      label: 'Alt text (required)', value: state.doc.assets?.[path]?.alt?.en || '',
      help: 'Say what the image shows, for people using screen readers and for search engines. Example: "Team Gamma car in the GUNT HM 170 wind tunnel, side view".',
      required: true, multiline: true, confirmLabel: 'Add image',
    });
    if (altText == null) return null;
  }

  const type = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', stl: 'model/stl', pdf: 'application/pdf', csv: 'text/csv', txt: 'text/plain' }[outExt] || 'application/octet-stream';
  const exists = state.base.assets.has(path) && !state.deletions.has(path);
  if (!exists) await addPendingFile(path, new Blob([result.bytes], { type }), type);
  else state.deletions.delete(path);
  state.doc.assets ||= {};
  state.doc.assets[path] = {
    ...(state.doc.assets[path] || {}),
    ...(kind === 'image' ? { alt: { en: altText } } : {}),
    kind, bytes: result.bytes.byteLength,
    ...(result.info.width ? { width: result.info.width, height: result.info.height } : {}),
    keepOriginal: true, uploadedAt: state.doc.assets[path]?.uploadedAt || new Date().toISOString(),
  };
  touch();
  const notes = [...(result.info.notes || [])];
  if (kind === 'image' && result.info.width && result.info.width < 1200) notes.push(`This image is only ${result.info.width} px wide and may look soft on large screens.`);
  toast(`${exists ? 'Already uploaded — reused' : 'Added'}: ${file.name}${notes.length ? ` — ${notes.join(' ')}` : ''}`, { kind: 'success', timeout: notes.length ? 9000 : 4000 });
  return path;
}

/** Pick + upload in one step. Returns paths of the files that were added. */
export async function pickAndUpload(kind, { multiple = false } = {}) {
  const files = await pickFiles(kind, { multiple });
  const out = [];
  for (const f of files) { const p = await uploadFile(f, kind); if (p) out.push(p); }
  return out;
}
