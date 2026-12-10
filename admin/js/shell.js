// Admin layout: sidebar (desktop) / bottom tabs + "More" sheet (phone), top bar with save state, Preview, Publish.
import { h, icon } from '../../js/shared/dom.js';
import { state, onChange, isDirty, changeSummary, flushSave, saveStatus } from './state.js';
import { openPublish } from './publish-ui.js';
import { siteUrl } from './config.js';

export const NAV = [
  ['', 'Dashboard', 'home'],
  ['projects', 'Projects', 'folder'],
  ['sections', 'Home sections', 'list'],
  ['timeline', 'Timeline', 'history'],
  ['awards', 'Awards', 'award'],
  ['skills', 'Skills', 'tool'],
  ['certificates', 'Certificates', 'file'],
  ['categories', 'Categories', 'list'],
  ['text', 'Site text', 'text'],
  ['media', 'Media', 'image'],
  ['settings', 'Settings', 'gear'],
  ['history', 'History', 'history'],
];
const TABS = ['', 'projects', 'media', 'settings'];

let main; let navEls = []; let statusEl; let publishBtn; let deployEl;
let handlers = {};

export function renderShell(root, h_) {
  handlers = h_;
  const link = ([r, label, ic], cls) => h(`a.${cls}`, { href: `#/${r}`, dataset: { route: r } }, icon(ic), h('span', label));
  const side = h('nav.side', { 'aria-label': 'Admin sections' },
    h('div.side__brand', h('span.side__dot'), h('span', 'Admin'), h('span.side__repo.mono', `${state.cfg.owner}/${state.cfg.repo}`)),
    h('div.side__links', NAV.map((n) => link(n, 'side__link'))),
    h('div.side__foot',
      h('a.side__link', { href: siteUrl(''), target: '_blank', rel: 'noopener' }, icon('external'), h('span', 'View live site')),
      h('button.side__link', { type: 'button', onclick: handlers.onLogout }, icon('logout'), h('span', 'Log out'))));
  const more = h('button.tab', { type: 'button', 'aria-haspopup': 'dialog', onclick: openMore }, icon('dots'), h('span', 'More'));
  const tabs = h('nav.tabs', { 'aria-label': 'Admin sections' }, TABS.map((r) => link(NAV.find((n) => n[0] === r), 'tab')), more);

  statusEl = h('span.save-state', { role: 'status', 'aria-live': 'polite' });
  deployEl = h('a.deploy', { hidden: true, target: '_blank', rel: 'noopener' });
  publishBtn = h('button.btn.btn--primary.publish-btn', { type: 'button', onclick: () => openPublish() }, 'Publish', h('span.badge-count', { hidden: true }));
  const top = h('header.topbar',
    h('div.topbar__title', h('span.topbar__name', state.doc.settings?.name?.en || 'Portfolio'), statusEl),
    h('div.topbar__actions',
      deployEl,
      h('button.btn.btn--ghost', { type: 'button', onclick: preview, title: 'Open the site with your unpublished edits' }, icon('eye'), h('span.hide-sm', 'Preview')),
      publishBtn));
  main = h('main.main', { id: 'main', tabindex: '-1' });
  const banner = h('p.repo-note', icon('alert'), h('span', 'This repository is public. Drafts and hidden items are not shown on the site, but anyone can read their text and files on GitHub.'));
  root.replaceChildren(side, h('div.content', top, banner, main), tabs);
  navEls = [...root.querySelectorAll('[data-route]')];
  onChange(updateStatus);
  updateStatus();
}

export function setView(routeName, node) {
  const name = routeName === 'project' ? 'projects' : routeName;
  for (const a of navEls) {
    if (a.dataset.route === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  main.replaceChildren(node);
  main.focus({ preventScroll: true });
  window.scrollTo(0, 0);
  const title = NAV.find((n) => n[0] === name)?.[1] || 'Admin';
  document.title = `${title} · Admin`;
}

function updateStatus() {
  if (!statusEl) return;
  const dirty = isDirty();
  const n = dirty ? changeSummary().length : 0;
  statusEl.textContent = saveStatus === 'error' ? 'Autosave failed — your browser storage may be full'
    : saveStatus === 'saving' ? 'Saving in this browser…'
      : dirty ? `${n} unpublished change${n === 1 ? '' : 's'} · saved in this browser` : 'Everything is published';
  statusEl.dataset.state = saveStatus === 'error' ? 'error' : dirty ? 'dirty' : 'clean';
  const badge = publishBtn.querySelector('.badge-count');
  badge.hidden = !dirty; badge.textContent = String(n || '');
  publishBtn.classList.toggle('is-idle', !dirty);
  const d = state.lastPublish?.deploy;
  deployEl.hidden = !d;
  if (d) {
    deployEl.dataset.state = d.state;
    deployEl.textContent = { waiting: 'Deploy queued…', building: 'Deploying…', built: 'Live ✓', errored: 'Deploy failed', unavailable: 'Published', timeout: 'Deploy slow' }[d.state] || d.state;
    deployEl.title = d.message || '';
    deployEl.href = `https://github.com/${state.cfg.owner}/${state.cfg.repo}/actions`;
  }
}

async function preview() {
  await flushSave();
  const hash = location.hash;
  const m = hash.match(/^#\/project\/(p_[a-z0-9]+)/);
  window.open(siteUrl(m ? `project.html?id=${m[1]}&preview=1` : 'index.html?preview=1'), '_blank', 'noopener');
}

function openMore() {
  const sheet = h('dialog.sheet', { 'aria-label': 'More sections' },
    h('div.sheet__grid', NAV.filter((n) => !TABS.includes(n[0])).map(([r, label, ic]) => h('a.sheet__item', { href: `#/${r}`, onclick: () => sheet.close() }, icon(ic), h('span', label)))),
    h('div.sheet__foot',
      h('a.btn.btn--ghost', { href: siteUrl(''), target: '_blank', rel: 'noopener' }, 'View live site'),
      h('button.btn.btn--ghost', { type: 'button', onclick: () => { sheet.close(); handlers.onLogout(); } }, 'Log out'),
      h('button.btn', { type: 'button', onclick: () => sheet.close() }, 'Close')));
  sheet.addEventListener('close', () => sheet.remove());
  sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });
  document.body.append(sheet);
  sheet.showModal();
}

export const refresh = () => handlers.onRefresh?.();
