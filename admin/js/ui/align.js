// Crop & align for before/after comparisons: the "before" image is kept as it is; the "after" image is scaled and
// moved over it (onion-skin view) and saved as a NEW file with exactly the before image's size.
import { h } from '../../../js/shared/dom.js';
import { fileUrl } from '../state.js';
import { openDialog } from './dialog.js';

export function loadImage(path) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => rej(new Error(`Could not load ${path.split('/').pop()}. If it was just published, wait until the site has finished deploying.`));
    img.src = fileUrl(path);
  });
}

/** { w, h } of an image path (from the media library details, or by loading it). */
export async function imageSize(doc, path) {
  const m = doc.assets?.[path];
  if (m?.width && m?.height) return { w: m.width, h: m.height };
  const img = await loadImage(path);
  return { w: img.naturalWidth, h: img.naturalHeight };
}

/** Human-readable problems with a pair of images (empty array = fine). */
export function pairProblems(a, b) {
  const out = [];
  if (!a || !b) return out;
  const ra = a.w / a.h; const rb = b.w / b.h;
  if (Math.abs(ra - rb) > 0.01) out.push(`Different shapes: ${a.w}×${a.h} (${ra.toFixed(2)}:1) and ${b.w}×${b.h} (${rb.toFixed(2)}:1). The slider will not line up.`);
  else if (a.w !== b.w) out.push(`Different sizes: ${a.w}×${a.h} and ${b.w}×${b.h}. Same shape, so it lines up, but one will look softer.`);
  return out;
}

/**
 * Open the align tool. Resolves with a Blob (PNG/JPEG/WebP like the after image, before's size) or null.
 */
export async function alignDialog(beforePath, afterPath) {
  const [A, B] = await Promise.all([loadImage(beforePath), loadImage(afterPath)]);
  const W = A.naturalWidth; const H = A.naturalHeight;
  const cover = Math.max(W / B.naturalWidth, H / B.naturalHeight);
  const st = { zoom: 1, dx: 0, dy: 0, opacity: 0.5 }; // dx/dy in output pixels
  const canvas = h('canvas.align__canvas', { width: W, height: H, 'aria-label': 'Preview: after image over before image' });
  const ctx = canvas.getContext('2d');
  const drawAfter = (c, alpha) => {
    const s = cover * st.zoom; const w = B.naturalWidth * s; const hh = B.naturalHeight * s;
    c.globalAlpha = alpha;
    c.drawImage(B, (W - w) / 2 + st.dx, (H - hh) / 2 + st.dy, w, hh);
    c.globalAlpha = 1;
  };
  const draw = () => { ctx.clearRect(0, 0, W, H); ctx.drawImage(A, 0, 0, W, H); drawAfter(ctx, st.opacity); };
  const slider = (label, min, max, step, key, fmt) => {
    const out = h('output.mono', fmt(st[key]));
    const input = h('input', { type: 'range', min, max, step, value: st[key] });
    input.addEventListener('input', () => { st[key] = Number(input.value); out.textContent = fmt(st[key]); draw(); });
    return h('label.align__ctl', h('span', label), input, out);
  };
  const nudge = (dx, dy) => () => { st.dx += dx; st.dy += dy; draw(); };
  // drag to move (works with mouse and touch)
  let drag = null;
  canvas.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, dx: st.dx, dy: st.dy }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const k = W / canvas.getBoundingClientRect().width;
    st.dx = drag.dx + (e.clientX - drag.x) * k; st.dy = drag.dy + (e.clientY - drag.y) * k; draw();
  });
  canvas.addEventListener('pointerup', () => { drag = null; });
  draw();

  const step = Math.max(1, Math.round(W / 400));
  const ok = await openDialog({
    title: 'Crop & align', wide: true,
    content: h('div.align',
      h('p.field__help', 'The “after” image is shown on top of the “before” image. Drag it (or use the arrows) and zoom until the two line up, then save. The before image is not changed; a new, matching copy of the after image is saved.'),
      h('div.align__stage', canvas),
      h('div.align__ctls',
        slider('See-through', 0, 1, 0.05, 'opacity', (v) => `${Math.round(v * 100)}%`),
        slider('Zoom', 0.5, 2, 0.005, 'zoom', (v) => `${Math.round(v * 100)}%`),
        h('div.align__nudge', { role: 'group', 'aria-label': 'Move after image' },
          h('button.btn.btn--sm', { type: 'button', 'aria-label': 'Move left', onclick: nudge(-step, 0) }, '←'),
          h('button.btn.btn--sm', { type: 'button', 'aria-label': 'Move up', onclick: nudge(0, -step) }, '↑'),
          h('button.btn.btn--sm', { type: 'button', 'aria-label': 'Move down', onclick: nudge(0, step) }, '↓'),
          h('button.btn.btn--sm', { type: 'button', 'aria-label': 'Move right', onclick: nudge(step, 0) }, '→'),
          h('button.btn.btn--sm.btn--ghost', { type: 'button', onclick: () => { Object.assign(st, { zoom: 1, dx: 0, dy: 0 }); draw(); } }, 'Reset'))),
      h('p.field__help', `Saved size: ${W} × ${H} px (same as the before image). Parts of the after image outside this frame are cropped off.`)),
    buttons: [{ label: 'Cancel', value: false }, { label: 'Save aligned copy', value: true, kind: 'primary' }],
  });
  if (!ok) return null;
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const c2 = out.getContext('2d');
  c2.fillStyle = '#000'; c2.fillRect(0, 0, W, H);
  drawAfter(c2, 1);
  const ext = afterPath.split('.').pop().toLowerCase();
  const type = ext === 'png' ? 'image/png' : ext === 'webp' ? 'image/webp' : 'image/jpeg';
  return new Promise((res) => out.toBlob(res, type, 0.95));
}
