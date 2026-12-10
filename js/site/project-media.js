// Project page media blocks: 3D models (lazy), PDF documents, video embeds.
import { h, icon } from '../shared/dom.js';
import { t, loc } from '../shared/i18n.js';
import { assetUrl } from './data.js';

const fmtSize = (n) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
let warm = null; // the viewer code starts downloading as soon as a visitor shows interest (hover / focus / touch)
const warmUp = () => { warm ||= import('./stl-viewer.js'); return warm; };

/** 3D model card: preview image until "View 3D" is tapped, then three.js loads with a progress indicator. */
export function renderModel(m, doc) {
  if (!m?.asset) return null;
  const stage = h('div.viewer__stage', { dir: 'ltr' }); // 3D controls stay left-to-right in any language
  const status = h('p.viewer__status.mono', { role: 'status', 'aria-live': 'polite' });
  const tools = h('div.viewer__tools', { dir: 'ltr', hidden: true });
  const preview = m.preview
    ? h('img.viewer__preview', { src: assetUrl(m.preview), alt: loc(m.alt), loading: 'lazy' })
    : h('div.media-ph.mono', { role: 'img', 'aria-label': loc(m.alt) || t('project.models') }, icon('cube'));
  const bytes = doc?.assets?.[m.asset]?.bytes;
  const btn = h('button.pill.viewer__btn', { type: 'button' }, icon('cube'), t('project.view3d'), bytes ? h('span.viewer__size', fmtSize(bytes)) : null);
  stage.append(preview, btn);
  for (const ev of ['pointerenter', 'focus', 'touchstart']) btn.addEventListener(ev, warmUp, { once: true, passive: true });

  btn.addEventListener('click', async () => {
    btn.disabled = true; btn.hidden = true;
    status.textContent = t('project.loading3d', { p: 0 });
    stage.classList.add('is-loading');
    const ctrl = new AbortController();
    const cancel = h('button.pill.pill--ghost', { type: 'button', onclick: () => ctrl.abort() }, t('project.cancel3d'));
    tools.replaceChildren(cancel); tools.hidden = false;
    try {
      const { mountStlViewer } = await warmUp();
      const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#FF2D78';
      const viewer = await mountStlViewer(stage, assetUrl(m.asset), {
        accent, signal: ctrl.signal, size: bytes || 0,
        onProgress: (p) => { status.textContent = t('project.loading3d', { p }); },
        onStage: () => { status.textContent = t('project.preparing3d'); },
      });
      preview.remove(); stage.classList.remove('is-loading'); stage.classList.add('is-live');
      status.textContent = t('project.hint3d');
      let wire = false;
      const wireBtn = h('button.pill.pill--ghost', { type: 'button', 'aria-pressed': 'false' }, t('project.wireframe'));
      wireBtn.onclick = () => { wire = !wire; viewer.setWireframe(wire); wireBtn.setAttribute('aria-pressed', String(wire)); };
      tools.replaceChildren(wireBtn, h('button.pill.pill--ghost', { type: 'button', onclick: () => viewer.reset() }, t('project.resetView')));
      tools.hidden = false;
      addEventListener('pagehide', () => viewer.dispose(), { once: true });
    } catch (e) {
      const cancelled = e?.name === 'AbortError';
      if (!cancelled) { console.error('3D model failed to load', e); warm = null; }
      stage.classList.remove('is-loading');
      status.textContent = cancelled ? '' : t('project.error3d');
      tools.hidden = true; tools.replaceChildren();
      btn.hidden = false; btn.disabled = false; btn.focus();
    }
  });
  return h('figure.viewer', stage, h('figcaption.viewer__foot', h('div', loc(m.title) && h('strong', loc(m.title)), status), tools));
}

export function renderDocument(d) {
  if (!d?.asset) return null;
  const url = assetUrl(d.asset);
  const title = loc(d.title) || d.asset.split('/').pop();
  // The PDF (and the browser's PDF viewer) only loads when the block comes near the screen.
  const slot = h('div.doc__frame.doc__frame--wait', h('a.pill.pill--ghost', { href: url, target: '_blank', rel: 'noopener' }, icon('file'), t('project.openPdf')));
  const mount = () => slot.replaceWith(h('object.doc__frame', { data: url, type: 'application/pdf', 'aria-label': title },
    h('a.pill.pill--ghost', { href: url, target: '_blank', rel: 'noopener' }, icon('file'), t('project.openPdf'))));
  if (typeof IntersectionObserver === 'function') {
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); mount(); } }, { rootMargin: '300px 0px' });
    io.observe(slot);
  } else queueMicrotask(mount);
  return h('figure.doc',
    slot,
    h('figcaption.doc__cap', h('strong', title),
      h('a.mono', { href: url, target: '_blank', rel: 'noopener' }, t('project.openPdf'), ' ', icon('external'))));
}

export function renderVideo(v) {
  const id = encodeURIComponent(v?.videoId || '');
  if (!id) return null;
  const src = v.provider === 'vimeo'
    ? `https://player.vimeo.com/video/${id}?dnt=1`
    : `https://www.youtube-nocookie.com/embed/${id}?rel=0`;
  return h('figure.video',
    h('div.video__frame', h('iframe', {
      src, title: loc(v.title) || t('project.videos'), loading: 'lazy', allowfullscreen: true,
      allow: 'accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen', referrerpolicy: 'strict-origin-when-cross-origin',
    })),
    loc(v.title) && h('figcaption', loc(v.title)));
}
