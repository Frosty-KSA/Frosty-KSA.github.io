// Upload flow: pick file → size checks → worker (metadata strip / STL conversion / hash) → alt text → pending file.
// Files are only stored in the browser until Publish sends them to GitHub in one commit.
import { h } from '../../js/shared/dom.js';
import { ASSET_FOLDERS, ASSET_EXT, SIZE_WARN_BYTES, SIZE_BLOCK_BYTES, slugify } from '../../js/shared/schema.js';
import { state, addPendingFile, touch } from './state.js';
import { openDialog, confirmDialog } from './ui/dialog.js';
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
function runWorker(kind, buffer, onProgress, opts = {}) {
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
    worker.postMessage({ id, kind, buffer, opts }, [buffer]);
  });
}

function extOf(name) { return (name.match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase(); }

/**
 * Prepare one file and add it as a pending upload. Returns the asset path, or null if cancelled/blocked.
 * @param {File} file
 * @param {'image'|'model'|'pdf'|'csv'|'cv'} kind
 * @param {{ alt?: string, askAlt?: boolean, imageHint?: 'photo'|'cfd'|'screenshot', quality?: 'jpeg'|'webp'|'original' }} [opts]
 *   imageHint picks the default quality: photos are optimised, CFD plots and screenshots keep full quality.
 */
export async function uploadFile(file, kind, { alt = '', askAlt = true, imageHint = 'photo', quality = null } = {}) {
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

  let altText = alt;
  let mode = 'original';
  if (kind === 'image') {
    const lossy = ['jpeg', 'webp'].includes(result.info.imageType); // PNG stays PNG, GIF stays GIF
    mode = quality || (lossy && imageHint === 'photo' ? 'jpeg' : 'original');
    if (askAlt && !altText) {
      const choice = await imageDialog(file, result, { lossy, mode });
      if (!choice) return null;
      ({ alt: altText, mode } = choice);
    }
    if (lossy && mode !== 'original') {
      const again = toast(`Optimising ${file.name}…`, { timeout: 0 });
      try {
        const type = result.info.imageType === 'webp' ? 'image/webp' : 'image/jpeg';
        const r2 = await runWorker('reencode', result.bytes.slice().buffer, null, { type, format: mode, quality: mode === 'webp' ? 0.82 : 0.85 });
        r2.info.notes = [...(result.info.notes || []), ...(r2.info.notes || [])];
        result = { ...r2, info: { ...result.info, ...r2.info } };
      } catch (e) {
        result.info.notes.push(`Could not optimise (${e.message}); the original quality was kept.`);
      } finally { again.remove(); }
    }
  }

  const outExt = kind === 'model' ? 'stl' : result.info.ext || (ext === 'jpeg' ? 'jpg' : ext);
  const base = slugify(file.name.replace(/\.[^.]+$/, '')).slice(0, 40) || kind;
  const path = `assets/${ASSET_FOLDERS[kind]}/${base}-${result.hash.slice(0, 8)}.${outExt}`;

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
    keepOriginal: kind !== 'image' || !result.info.optimised, uploadedAt: state.doc.assets[path]?.uploadedAt || new Date().toISOString(),
  };
  touch();
  const notes = [...(result.info.notes || [])];
  if (kind === 'image' && result.info.width && result.info.width < 1200) notes.push(`This image is only ${result.info.width} px wide and may look soft on large screens.`);
  toast(`${exists ? 'Already uploaded — reused' : 'Added'}: ${file.name}${notes.length ? ` — ${notes.join(' ')}` : ''}`, { kind: 'success', timeout: notes.length ? 9000 : 4000 });
  return path;
}

/** Pick + upload in one step. Returns paths of the files that were added. */
export async function pickAndUpload(kind, { multiple = false, imageHint = 'photo' } = {}) {
  const files = await pickFiles(kind, { multiple });
  const out = [];
  for (const f of files) { const p = await uploadFile(f, kind, { imageHint }); if (p) out.push(p); }
  return out;
}

/** Alt text (required) + quality choice for one image. Resolves { alt, mode } or null when cancelled. */
async function imageDialog(file, result, { lossy, mode }) {
  const { width, height } = result.info;
  const ta = h('textarea.input', { rows: 3, 'aria-describedby': 'img-alt-help' });
  const err = h('p.field__error', { hidden: true }, 'Alt text is required.');
  const opt = (value, title, desc) => h('label.tpl-card', h('input', { type: 'radio', name: 'q', value, checked: value === mode, onchange: () => { mode = value; } }),
    h('span.tpl-card__body', h('b', title), h('span', desc)));
  const size = `${width && height ? `${width} × ${height} px · ` : ''}${fmtBytes(result.bytes.byteLength)}`;
  const ok = await openDialog({
    title: 'Add image', wide: true,
    content: h('div.new-project',
      h('p.muted', `${file.name} · ${size}`),
      h('label.field', h('span.field__label', 'Alt text (required)'), ta,
        h('span.field__help#img-alt-help', 'Say what the image shows, for people using screen readers and for search engines. Example: "Team Gamma car in the GUNT HM 170 wind tunnel, side view".'), err),
      lossy
        ? h('fieldset.tpl-grid', h('legend.field__label', 'Quality'),
          opt('jpeg', 'Optimised JPEG', `For photos. Smaller and faster to load; at most ${MAX_WIDTH} px wide (never smaller than that).`),
          opt('webp', 'Optimised WebP', 'Like JPEG but usually about a quarter smaller.'),
          opt('original', 'Keep original quality', 'No re-compression. Best for CFD plots, screenshots and drawings.'))
        : h('p.field__help', `${result.info.imageType === 'png' ? 'PNG' : 'This image'} is kept exactly as it is (lossless); only hidden metadata is removed.`)),
    buttons: [{ label: 'Cancel', value: false }, { label: 'Add image', value: true, kind: 'primary',
      onClick: () => { if (!ta.value.trim()) { err.hidden = false; ta.focus(); return false; } return true; } }],
  });
  return ok ? { alt: ta.value.trim(), mode } : null;
}

const MAX_WIDTH = 2560;
