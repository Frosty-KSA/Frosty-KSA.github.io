// Field for choosing a file: shows the current file (thumbnail for images), Upload new / Choose existing / Remove.
import { h, icon } from '../../../js/shared/dom.js';
import { state, touch, fileUrl } from '../state.js';
import { pickAndUpload, fmtBytes } from '../upload.js';
import { openDialog } from './dialog.js';

const KIND_OF = (path) => {
  const folder = path.split('/')[1];
  return { img: 'image', models: 'model', docs: 'pdf', data: 'csv', cv: 'cv' }[folder] || 'other';
};

/** Every uploaded file (published + pending, minus deleted) of a kind. */
export function listAssets(kind) {
  const paths = new Set([...state.base.assets.keys(), ...state.pending.keys()]);
  for (const p of state.deletions) paths.delete(p);
  return [...paths].filter((p) => !kind || KIND_OF(p) === kind || (kind === 'pdf' && KIND_OF(p) === 'cv')).sort();
}

export function assetSize(path) {
  return state.pending.get(path)?.size ?? state.base.assets.get(path)?.size ?? state.doc.assets?.[path]?.bytes ?? 0;
}

export function thumb(path, kind = KIND_OF(path)) {
  if (!path) return h('div.thumb.thumb--empty', icon(kind === 'image' ? 'image' : 'file'));
  if (kind === 'image') return h('div.thumb', h('img', { src: fileUrl(path), alt: '', loading: 'lazy', decoding: 'async' }));
  return h('div.thumb.thumb--file', icon(kind === 'model' ? 'cube' : 'file'), h('span', path.split('.').pop().toUpperCase()));
}

/** Dialog listing existing files of a kind. Resolves with a path or null. */
export function chooseExisting(kind) {
  const items = listAssets(kind);
  return openDialog({
    title: 'Choose an uploaded file', wide: true, buttons: [{ label: 'Cancel', value: null }],
    content: (close) => (items.length
      ? h('ul.picker-grid', items.map((p) => h('li', h('button.picker-item', { type: 'button', onclick: () => close(p) },
        thumb(p), h('span.picker-item__name', p.split('/').pop()),
        h('span.picker-item__meta', `${fmtBytes(assetSize(p))}${state.pending.has(p) ? ' · not published yet' : ''}`)))))
      : h('p', 'No files of this type have been uploaded yet. Use "Upload" instead.')),
  });
}

/**
 * @param {object} obj   object holding the path
 * @param {string} key   property name (e.g. 'asset')
 * @param {string} label
 * @param {'image'|'model'|'pdf'|'csv'|'cv'} kind
 * @param {{ help?: string, altTarget?: object, onChange?: Function }} [opts]
 *        altTarget: localized object (e.g. hero.alt) to prefill with the uploaded image's alt text when empty.
 */
export function assetField(obj, key, label, kind, { help = '', altTarget = null, onChange, imageHint = 'photo' } = {}) {
  const box = h('div.asset-field');
  const set = (path) => {
    const old = obj[key];
    obj[key] = path || '';
    if (path && altTarget && !altTarget.en) altTarget.en = state.doc.assets?.[path]?.alt?.en || '';
    touch(); render(); onChange?.(obj[key]);
    if (old && old !== obj[key]) import('./cleanup.js').then((m) => m.offerDelete(old));
  };
  const render = () => {
    const path = obj[key];
    const missing = path && !listAssets().includes(path);
    box.replaceChildren(
      thumb(path, kind === 'cv' ? 'pdf' : kind),
      h('div.asset-field__info',
        h('span.asset-field__name', path ? path.split('/').pop() : 'No file chosen'),
        path && h('span.asset-field__meta', missing ? 'File not found in the repository' : `${fmtBytes(assetSize(path))}${state.pending.has(path) ? ' · will upload on Publish' : ''}`),
        h('div.asset-field__btns',
          h('button.btn.btn--sm', { type: 'button', onclick: async () => { const [p] = await pickAndUpload(kind, { imageHint }); if (p) set(p); } }, icon('upload'), path ? 'Replace' : 'Upload'),
          h('button.btn.btn--sm.btn--ghost', { type: 'button', onclick: async () => { const p = await chooseExisting(kind === 'cv' ? 'pdf' : kind); if (p) set(p); } }, 'Choose existing'),
          path && h('button.btn.btn--sm.btn--ghost', { type: 'button', onclick: () => set('') }, 'Remove'))));
    if (missing) box.classList.add('is-missing'); else box.classList.remove('is-missing');
  };
  render();
  return h('div.field', h('span.field__label', label), box,
    h('p.field__help', help || (kind === 'image' ? 'PNG, JPEG, WebP or GIF. Location and camera data are removed automatically; quality is kept.' : kind === 'model' ? 'STL (ASCII files are converted to smaller binary STL automatically, without changing the shape).' : kind === 'csv' ? 'CSV or TXT (comma, semicolon or tab separated; decimal commas are fine).' : 'PDF.')),
    h('p.field__help.muted', '“Remove” only unlinks the file here. Delete files completely in Media.'));
}
