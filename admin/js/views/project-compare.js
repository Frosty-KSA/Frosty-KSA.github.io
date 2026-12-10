// Before / after comparisons in the project editor: pick two images, see size/shape warnings, crop & align.
import { h, icon } from '../../../js/shared/dom.js';
import { newId } from '../../../js/shared/schema.js';
import { state, touch } from '../state.js';
import { loc, section } from '../ui/fields.js';
import { listEditor } from '../ui/list-editor.js';
import { assetField } from '../ui/asset-picker.js';
import { uploadFile } from '../upload.js';
import { imageSize, pairProblems, alignDialog } from '../ui/align.js';
import { openDialog } from '../ui/dialog.js';
import { toast } from '../ui/toast.js';
import { offerDelete } from '../ui/cleanup.js';

export const emptyComparison = () => ({ id: newId('cmp'), before: '', after: '', alt: { en: '' }, labelBefore: { en: 'Before' }, labelAfter: { en: 'After' }, caption: { en: '' } });

function checkBox(c, rerender) {
  const box = h('div.cmp-check', { role: 'status' });
  if (!c.before || !c.after) { box.append(h('p.field__help', 'Choose both images to check that they line up.')); return box; }
  box.append(h('p.field__help', 'Checking the two images…'));
  Promise.all([imageSize(state.doc, c.before), imageSize(state.doc, c.after)]).then(([a, b]) => {
    const problems = pairProblems(a, b);
    box.replaceChildren(
      problems.length
        ? h('div.cmp-check__warn', icon('alert'), h('div', problems.map((p) => h('p', p))))
        : h('p.cmp-check__ok', icon('check'), ` Both images are ${a.w} × ${a.h} px — they line up.`),
      h('button.btn.btn--sm', { type: 'button', onclick: () => align(c, rerender) }, 'Crop & align…'));
  }).catch((e) => box.replaceChildren(h('p.field__error', e.message)));
  return box;
}

async function align(c, rerender) {
  let blob;
  try { blob = await alignDialog(c.before, c.after); } catch (e) { await openDialog({ title: 'Could not open the images', content: e.message }); return; }
  if (!blob) return;
  const name = `${c.after.split('/').pop().replace(/-[0-9a-f]{8}\.\w+$/, '').replace(/\.\w+$/, '')}-aligned.${c.after.split('.').pop()}`;
  const path = await uploadFile(new File([blob], name, { type: blob.type }), 'image', { alt: state.doc.assets?.[c.after]?.alt?.en || c.alt?.en || 'Aligned comparison image', askAlt: false, quality: 'original' });
  if (!path) return;
  const old = c.after;
  c.after = path; touch(); rerender();
  toast('Aligned copy saved and used as the “after” image.', { kind: 'success' });
  offerDelete(old);
}

export function comparePanel(p) {
  p.comparisons ||= [];
  const list = listEditor({
    items: p.comparisons, addLabel: 'Add comparison', name: (c) => `this comparison${c.caption?.en ? ` (“${c.caption.en}”)` : ''}`,
    create: emptyComparison,
    render: (c, i, rerender) => h('div.media-row',
      h('div.media-row__fields',
        assetField(c, 'before', 'Before (left) image', 'image', { onChange: rerender, imageHint: 'cfd' }),
        assetField(c, 'after', 'After (right) image', 'image', { onChange: rerender, imageHint: 'cfd' }),
        checkBox(c, rerender)),
      h('div.media-row__fields',
        loc(c, 'alt', 'Alt text (required)', { multiline: true, rows: 2, help: 'Describe what is compared, e.g. “Pressure on the rear wing: baseline vs revision 4”.' }),
        h('div.inline-fields', loc(c, 'labelBefore', 'Left label'), loc(c, 'labelAfter', 'Right label')),
        loc(c, 'caption', 'Caption (optional)', { multiline: true, rows: 2 }))),
  });
  return section('Before / after comparisons',
    h('p.field__help', 'Visitors drag a divider to compare two images, e.g. two CFD runs or two design revisions.'),
    h('p.field__help', icon('alert'), ' For the slider to make sense, take both pictures from the same camera position and zoom (in CFD: save both with the same view, same colour scale and same image size).'),
    list);
}
