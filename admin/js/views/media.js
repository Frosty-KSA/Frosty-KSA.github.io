// Media library: every uploaded file, where it is used, alt text, upload, delete (usage-checked), unused clean-up.
import { h, icon } from '../../../js/shared/dom.js';
import { collectAssetRefs } from '../../../js/shared/asset-refs.js';
import { state, touch, markDeleted, fileUrl } from '../state.js';
import { listAssets, assetSize, thumb } from '../ui/asset-picker.js';
import { pickAndUpload, fmtBytes } from '../upload.js';
import { openDialog, confirmDialog } from '../ui/dialog.js';
import { toast } from '../ui/toast.js';

const KINDS = [['image', 'Images'], ['model', '3D models'], ['pdf', 'PDFs'], ['csv', 'Data (CSV)']];

/** Remove every reference to `path`: list items whose main file it is are removed, other fields are cleared. */
export function unlinkEverywhere(doc, path) {
  const MEDIA_LISTS = new Set(['gallery', 'models', 'documents', 'comparisons', 'charts']);
  const walk = (v, key) => {
    if (Array.isArray(v)) {
      for (let i = v.length - 1; i >= 0; i--) {
        const x = v[i];
        if (MEDIA_LISTS.has(key) && x && typeof x === 'object' && (x.asset === path || x.before === path || x.after === path)) v.splice(i, 1);
        else walk(x, '');
      }
    } else if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) { if (x === path) v[k] = ''; else walk(x, k); }
    }
  };
  for (const [k, v] of Object.entries(doc)) if (k !== 'assets') walk(v, k);
}

async function deleteFile(path, rerender) {
  const places = collectAssetRefs(state.doc).get(path) || [];
  if (places.length) {
    const ok = await openDialog({
      title: 'This file is in use',
      content: h('div', h('p', `“${path.split('/').pop()}” is used in:`), h('ul', places.map((p) => h('li', p))),
        h('p', 'Deleting it removes it from all of these places. Gallery images, 3D models and documents that use it are removed from their lists; everything else just loses the file.')),
      buttons: [{ label: 'Cancel', value: false }, { label: 'Remove everywhere and delete', value: true, kind: 'danger' }],
    });
    if (!ok) return;
    unlinkEverywhere(state.doc, path);
  } else if (!(await confirmDialog('Delete file?', `Delete “${path.split('/').pop()}”? ${state.pending.has(path) ? 'It was never published.' : 'It is removed from the site when you publish (older versions keep it in History).'}`, { confirmLabel: 'Delete', danger: true }))) return;
  await markDeleted(path);
  rerender();
}

export async function cleanUp(rerender) {
  const refs = collectAssetRefs(state.doc);
  const unused = listAssets().filter((p) => !refs.has(p));
  if (!unused.length) { toast('No unused files. Everything uploaded is used somewhere.', { kind: 'success' }); return; }
  const boxes = unused.map((p) => h('label.check', h('input', { type: 'checkbox', checked: true, value: p }), h('span', `${p.split('/').pop()} · ${fmtBytes(assetSize(p))}`)));
  const total = unused.reduce((n, p) => n + assetSize(p), 0);
  const ok = await openDialog({
    title: `${unused.length} unused file${unused.length === 1 ? '' : 's'} (${fmtBytes(total)})`, wide: true,
    content: h('div', h('p', 'These files are not used anywhere on the site. Deleting them keeps the repository small. Older versions in History still contain them.'), h('div.checks', boxes)),
    buttons: [{ label: 'Cancel', value: false }, { label: 'Delete selected', value: true, kind: 'danger' }],
  });
  if (!ok) return;
  let n = 0;
  for (const b of boxes) if (b.firstChild.checked) { await markDeleted(b.firstChild.value); n++; }
  toast(`${n} file(s) will be deleted when you publish.`);
  rerender();
}

export function render() {
  const host = h('div');
  let kind = 'image';
  const draw = () => {
    const refs = collectAssetRefs(state.doc);
    const files = listAssets(kind);
    const tabs = h('div.seg', { role: 'tablist' }, KINDS.map(([k, label]) => h('button.seg__btn', {
      type: 'button', role: 'tab', 'aria-selected': String(k === kind), onclick: () => { kind = k; draw(); },
    }, `${label} (${listAssets(k).length})`)));
    const cards = files.map((p) => {
      const used = refs.get(p) || [];
      const meta = state.doc.assets?.[p];
      const alt = kind === 'image' ? h('input.input', { type: 'text', value: meta?.alt?.en || '', placeholder: 'Alt text (required)', 'aria-label': `Alt text for ${p.split('/').pop()}` }) : null;
      alt?.addEventListener('input', () => {
        state.doc.assets ||= {};
        state.doc.assets[p] ||= { kind: 'image' };
        state.doc.assets[p].alt = { en: alt.value };
        touch();
      });
      return h('li.media-card',
        h('a.media-card__thumb', { href: fileUrl(p), target: '_blank', rel: 'noopener', title: 'Open file' }, thumb(p, kind)),
        h('div.media-card__body',
          h('span.media-card__name', p.split('/').pop()),
          h('span.media-card__meta', [fmtBytes(assetSize(p)), meta?.width && `${meta.width} × ${meta.height}px`, state.pending.has(p) ? 'not published yet' : null].filter(Boolean).join(' · ')),
          alt,
          h('details.media-card__used', h('summary', used.length ? `Used in ${used.length} place${used.length === 1 ? '' : 's'}` : 'Not used'), used.length ? h('ul', used.map((u) => h('li', u))) : null),
          h('button.btn.btn--sm.btn--ghost.btn--danger-text', { type: 'button', onclick: () => deleteFile(p, draw) }, icon('trash'), 'Delete')));
    });
    host.replaceChildren(
      tabs,
      h('div.btn-row',
        h('button.btn', { type: 'button', onclick: async () => { if ((await pickAndUpload(kind, { multiple: true })).length) draw(); } }, icon('upload'), `Upload ${KINDS.find((k) => k[0] === kind)[1].toLowerCase()}`),
        h('button.btn.btn--ghost', { type: 'button', onclick: () => cleanUp(draw) }, 'Clean up unused files')),
      state.deletions.size > 0 && h('p.muted', `${state.deletions.size} file(s) marked for deletion on the next publish.`),
      cards.length ? h('ul.media-grid', cards) : h('p.muted', 'Nothing uploaded here yet.'));
  };
  draw();
  return h('div.view', h('div.view__head', h('h1', 'Media')),
    h('p.muted', 'All uploaded files. Files are uploaded to GitHub when you publish. Location and camera data are removed from photos automatically.'),
    host);
}
