// Media panels of the project editor: cover image, gallery, 3D models, PDFs, videos.
import { h, icon } from '../../../js/shared/dom.js';
import { newId, GALLERY_KINDS } from '../../../js/shared/schema.js';
import { state, touch } from '../state.js';
import { loc, select, section, field } from '../ui/fields.js';
import { listEditor } from '../ui/list-editor.js';
import { assetField } from '../ui/asset-picker.js';
import { pickAndUpload, uploadFile, fmtBytes } from '../upload.js';
import { stlInfo, renderPreview, HEAVY_TRIANGLES } from '../ui/stl-preview.js';
import { promptDialog } from '../ui/dialog.js';
import { toast } from '../ui/toast.js';
import { comparePanel } from './project-compare.js';
import { chartsPanel } from './project-charts.js';

const KIND_LABEL = { photo: 'Photo', cfd: 'CFD result', screenshot: 'Screenshot / drawing' };

/** Extract a video id from a pasted link (YouTube watch/short/embed/youtu.be, Vimeo) or return the input. */
export function parseVideo(input) {
  const s = String(input || '').trim();
  let m = s.match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  if (m) return { provider: 'youtube', videoId: m[1] };
  m = s.match(/vimeo\.com\/(?:video\/)?(\d{6,12})/);
  if (m) return { provider: 'vimeo', videoId: m[1] };
  if (/^\d{6,12}$/.test(s)) return { provider: 'vimeo', videoId: s };
  if (/^[A-Za-z0-9_-]{11}$/.test(s)) return { provider: 'youtube', videoId: s };
  return null;
}

const altOf = (path) => state.doc.assets?.[path]?.alt?.en || '';

export function mediaPanels(p) {
  // ---- gallery ----
  const gallery = listEditor({
    items: p.gallery, addLabel: 'Add one image', name: (g) => `this ${KIND_LABEL[g.kind]?.toLowerCase() || 'image'}`,
    create: async () => {
      const [path] = await pickAndUpload('image');
      return path ? { id: newId('g'), asset: path, alt: { en: altOf(path) }, caption: { en: '' }, kind: 'photo' } : null;
    },
    render: (g, i, rerender) => h('div.media-row',
      assetField(g, 'asset', 'Image', 'image', { altTarget: g.alt, onChange: rerender }),
      h('div.media-row__fields',
        loc(g, 'alt', 'Alt text (required)', { help: 'What the image shows, for screen readers.' }),
        loc(g, 'caption', 'Caption (optional)', { multiline: true, rows: 2, help: 'For CFD images, say what is shown, e.g. “Pressure coefficient on the rear wing at 20 m/s”.' }),
        select(g, 'kind', 'Type', GALLERY_KINDS.map((k) => [k, KIND_LABEL[k]])))),
  });
  const addMany = h('button.btn.btn--ghost', { type: 'button', onclick: async () => {
    const paths = await pickAndUpload('image', { multiple: true });
    for (const path of paths) p.gallery.push({ id: newId('g'), asset: path, alt: { en: altOf(path) }, caption: { en: '' }, kind: 'photo' });
    if (paths.length) { touch(); gallery.rerender(); }
  } }, icon('upload'), 'Upload several images');

  // ---- 3D models ----
  const models = listEditor({
    items: p.models, addLabel: 'Add 3D model', name: (m) => `“${m.title?.en || 'this model'}”`,
    create: async () => {
      const [path] = await pickAndUpload('model');
      return path ? { id: newId('m'), asset: path, preview: '', alt: { en: '' }, title: { en: '' } } : null;
    },
    render: (m, i, rerender) => h('div.media-row',
      h('div.media-row__fields', assetField(m, 'asset', 'STL file', 'model', { onChange: rerender }), modelTools(m, rerender)),
      h('div.media-row__fields',
        loc(m, 'title', 'Title', { placeholder: 'e.g. Final car — rev 4' }),
        assetField(m, 'preview', 'Preview image (shown before the 3D view loads)', 'image', { altTarget: m.alt, onChange: rerender }),
        loc(m, 'alt', 'Preview alt text'))),
  });

  // ---- documents ----
  const docs = listEditor({
    items: p.documents, addLabel: 'Add PDF', name: (d) => `“${d.title?.en || 'this document'}”`,
    create: async () => {
      const [path] = await pickAndUpload('pdf');
      return path ? { id: newId('d'), asset: path, title: { en: '' } } : null;
    },
    render: (d) => h('div.media-row', assetField(d, 'asset', 'PDF file', 'pdf'), h('div.media-row__fields', loc(d, 'title', 'Title', { placeholder: 'e.g. Design portfolio (PDF)' }))),
  });

  // ---- videos ----
  const videos = listEditor({
    items: p.videos, addLabel: 'Add video', name: (v) => `“${v.title?.en || 'this video'}”`,
    create: () => ({ id: newId('v'), provider: 'youtube', videoId: '', title: { en: '' } }),
    render: (v, i, rerender) => {
      const input = h('input.input', { type: 'text', value: v.videoId ? (v.provider === 'vimeo' ? `https://vimeo.com/${v.videoId}` : `https://youtu.be/${v.videoId}`) : '', placeholder: 'Paste a YouTube or Vimeo link' });
      const note = h('p.field__help', v.videoId ? `${v.provider === 'vimeo' ? 'Vimeo' : 'YouTube'} video ${v.videoId}` : 'The video is embedded without tracking cookies and only loads when a visitor presses play.');
      input.addEventListener('input', () => {
        const r = parseVideo(input.value);
        if (r) { Object.assign(v, r); note.textContent = `${r.provider === 'vimeo' ? 'Vimeo' : 'YouTube'} video ${r.videoId} ✓`; note.classList.remove('field__error'); }
        else { v.videoId = ''; note.textContent = 'That does not look like a YouTube or Vimeo link.'; note.classList.add('field__error'); }
        touch();
      });
      return h('div.media-row__fields', field('Video link', input), note, loc(v, 'title', 'Title'));
    },
  });

  return [
    section('Cover image', live((rerender) => [
      assetField(p.hero, 'asset', 'Cover image (card + top of project page)', 'image', { altTarget: p.hero.alt, onChange: rerender }),
      loc(p.hero, 'alt', 'Cover alt text', { help: 'Required when a cover image is set.' })])),
    section('Gallery', h('p.field__help', 'Opens in a full-screen viewer on the site. Drag to reorder.'), gallery, addMany),
    comparePanel(p),
    chartsPanel(p),
    section('3D models', h('p.field__help', 'Visitors see the preview image first; the 3D viewer only downloads when they press “View 3D”.'), models),
    section('Documents (PDF)', docs),
    section('Videos', videos),
  ];
}

/** Size / triangle check and "make preview image" for one 3D model. */
function modelTools(m, rerender) {
  const box = h('div.cmp-check', { role: 'status' });
  if (!m.asset) return box;
  box.append(h('p.field__help', 'Checking the model…'));
  stlInfo(m.asset).then(({ bytes, triangles }) => {
    const heavy = triangles > HEAVY_TRIANGLES || bytes > 25 * 1048576;
    const label = m.preview ? 'Re-make preview image from the model' : 'Make preview image from the model';
    const make = h('button.btn.btn--sm', { type: 'button' }, icon('image'), label);
    make.onclick = async () => {
      make.disabled = true; make.textContent = 'Rendering…';
      try {
        let alt = m.alt?.en?.trim();
        if (!alt) {
          alt = await promptDialog('Describe the preview', { label: 'Alt text (required)', required: true, multiline: true, confirmLabel: 'Make preview',
            help: 'E.g. "3D model of the Team Gamma car, front three-quarter view".' });
          if (!alt) return;
        }
        const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#FF2D78';
        const blob = await renderPreview(m.asset, { accent });
        const name = `${m.asset.split('/').pop().replace(/-[0-9a-f]{8}\.stl$/i, '').replace(/\.stl$/i, '')}-preview.png`;
        const path = await uploadFile(new File([blob], name, { type: 'image/png' }), 'image', { alt, askAlt: false, quality: 'original' });
        if (!path) return;
        m.preview = path; m.alt = m.alt || { en: '' }; m.alt.en = alt; touch(); rerender();
        toast('Preview image made from the model.', { kind: 'success' });
      } catch (e) {
        toast(`Could not render the model: ${e.message}`, { kind: 'error', timeout: 9000 });
      } finally { make.disabled = false; make.replaceChildren(icon('image'), label); }
    };
    box.replaceChildren(
      h(heavy ? 'div.cmp-check__warn' : 'p.cmp-check__ok', icon(heavy ? 'alert' : 'check'),
        ` ${fmtBytes(bytes)}${triangles != null ? ` · ${triangles.toLocaleString('en')} triangles` : ''}`,
        heavy ? ' — heavy for phones. Reduce the mesh (e.g. Fusion 360: Mesh → Reduce) to under ~300,000 triangles if you can.' : ''),
      make);
  }).catch((e) => box.replaceChildren(h('p.field__error', e.message)));
  return box;
}

/** A box that can redraw its own contents (e.g. after an upload fills in alt text). */
function live(fn) {
  const box = h('div.live');
  const draw = () => box.replaceChildren(...[fn(draw)].flat());
  draw();
  return box;
}
