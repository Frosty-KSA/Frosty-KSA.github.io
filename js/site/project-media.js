// Project page media blocks: 3D models (lazy), PDF documents, video embeds.
import { h, icon } from '../shared/dom.js';
import { t, loc } from '../shared/i18n.js';
import { assetUrl } from './data.js';

/** 3D model card: preview image until "View 3D" is tapped, then three.js loads with a progress indicator. */
export function renderModel(m) {
  if (!m?.asset) return null;
  const stage = h('div.viewer__stage', { dir: 'ltr' }); // 3D controls stay left-to-right in any language
  const status = h('p.viewer__status.mono', { role: 'status', 'aria-live': 'polite' });
  const tools = h('div.viewer__tools', { dir: 'ltr', hidden: true });
  const preview = m.preview
    ? h('img.viewer__preview', { src: assetUrl(m.preview), alt: loc(m.alt), loading: 'lazy' })
    : h('div.media-ph.mono', { role: 'img', 'aria-label': loc(m.alt) || t('project.models') }, icon('cube'));
  const btn = h('button.pill.viewer__btn', { type: 'button' }, icon('cube'), t('project.view3d'));
  stage.append(preview, btn);

  btn.addEventListener('click', async () => {
    btn.disabled = true; btn.hidden = true;
    status.textContent = t('project.loading3d', { p: 0 });
    stage.classList.add('is-loading');
    try {
      const { mountStlViewer } = await import('./stl-viewer.js');
      const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#FF2D78';
      const viewer = await mountStlViewer(stage, assetUrl(m.asset), {
        accent, onProgress: (p) => { status.textContent = t('project.loading3d', { p }); },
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
      console.error('3D model failed to load', e);
      stage.classList.remove('is-loading');
      status.textContent = t('project.error3d');
      btn.hidden = false; btn.disabled = false;
    }
  });
  return h('figure.viewer', stage, h('figcaption.viewer__foot', h('div', loc(m.title) && h('strong', loc(m.title)), status), tools));
}

export function renderDocument(d) {
  if (!d?.asset) return null;
  const url = assetUrl(d.asset);
  const title = loc(d.title) || d.asset.split('/').pop();
  return h('figure.doc',
    h('object.doc__frame', { data: url, type: 'application/pdf', 'aria-label': title },
      h('a.pill.pill--ghost', { href: url, target: '_blank', rel: 'noopener' }, icon('file'), t('project.openPdf'))),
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
