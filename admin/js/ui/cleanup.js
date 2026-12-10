// Unused-file helpers: find files nothing uses, and offer (never force) to delete a file that just became unused.
import { collectAssetRefs } from '../../../js/shared/asset-refs.js';
import { state, markDeleted } from '../state.js';
import { listAssets, assetSize } from './asset-picker.js';
import { confirmDialog } from './dialog.js';
import { toast } from './toast.js';
import { fmtBytes } from '../upload.js';

/** Uploaded files (published + pending) that nothing in the content references. */
export function unusedAssets() {
  const refs = collectAssetRefs(state.doc);
  return listAssets().filter((p) => !refs.has(p));
}

/** Every "assets/…" path inside an object (e.g. a deleted gallery item or comparison). */
export function assetsIn(obj, out = new Set()) {
  if (typeof obj === 'string') { if (obj.startsWith('assets/')) out.add(obj); } else if (obj && typeof obj === 'object') for (const v of Object.values(obj)) assetsIn(v, out);
  return out;
}

/** After a file was replaced/removed/unlinked: if it is now unused, show a toast offering to delete it (with confirmation). */
export function offerDelete(paths) {
  const unused = new Set(unusedAssets());
  const list = [...new Set([].concat(paths || []))].filter((p) => p && unused.has(p));
  if (!list.length) return null;
  const name = (p) => `“${p.split('/').pop()}”`;
  const bytes = list.reduce((n, p) => n + assetSize(p), 0);
  const what = list.length === 1 ? name(list[0]) : `${list.length} files`;
  return toast(`${what} ${list.length === 1 ? 'is' : 'are'} no longer used anywhere (${fmtBytes(bytes)}).`, {
    kind: 'info', timeout: 12000,
    action: { label: 'Delete…', run: async () => {
      if (!(await confirmDialog('Delete unused file?', `Delete ${list.map(name).join(', ')}? ${list.every((p) => state.pending.has(p)) ? 'It was never published.' : 'It is removed from the site when you publish (older versions keep it in History).'}`, { confirmLabel: 'Delete', danger: true }))) return;
      for (const p of list) await markDeleted(p);
      toast(`${what} will be deleted when you publish.`, { kind: 'success' });
    } },
  });
}
