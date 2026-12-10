// Admin entry: token gate → connect to GitHub → restore autosaved work → shell + hash router.
import { h } from '../../js/shared/dom.js';
import { getConfig } from './config.js';
import { getToken, clearToken, makeApi, verifyAccess } from './auth.js';
import { loadRepoState } from './repo.js';
import { describeError } from './github-api.js';
import * as store from './store.js';
import { state, resetToBase, loadPendingFromStore, flushSave, isDirty, saveStatus } from './state.js';
import { renderShell, setView } from './shell.js';
import { renderLogin } from './views/login.js';
import { openDialog } from './ui/dialog.js';
import { toast } from './ui/toast.js';
import { downloadBackup } from './publish-ui.js';

const app = document.getElementById('app');

const ROUTES = {
  '': () => import('./views/dashboard.js'),
  projects: () => import('./views/projects.js'),
  project: () => import('./views/project-edit.js'),
  sections: () => import('./views/sections.js'),
  timeline: () => import('./views/collections.js'),
  awards: () => import('./views/collections.js'),
  certificates: () => import('./views/collections.js'),
  categories: () => import('./views/collections.js'),
  skills: () => import('./views/skills.js'),
  text: () => import('./views/strings.js'),
  settings: () => import('./views/settings.js'),
  media: () => import('./views/media.js'),
  history: () => import('./views/history.js'),
};

export function go(route) { location.hash = `#/${route}`; }

async function route() {
  const [name = '', ...rest] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  const loader = ROUTES[name] || ROUTES[''];
  try {
    const mod = await loader();
    setView(name in ROUTES ? name : '', await mod.render({ name, params: rest, go }));
  } catch (e) {
    console.error(e);
    setView(name, h('div.panel', h('h1', 'Something went wrong'), h('p', e.message), h('button.btn', { type: 'button', onclick: route }, 'Try again')));
  }
}

/** Connect with the stored token and load the live content. */
export async function connect() {
  state.cfg = getConfig();
  state.api = makeApi(state.cfg);
  app.replaceChildren(h('p.boot', `Connecting to ${state.cfg.owner}/${state.cfg.repo}…`));
  try {
    const access = await verifyAccess(state.api, state.cfg.branch);
    state.pagesAccess = access.pages;
    state.repoInfo = access.repo;
    // the owner's own visits are not counted in GoatCounter on this browser (changeable in Settings)
    try { if (localStorage.getItem('skipgc') === null) localStorage.setItem('skipgc', '1'); } catch { /* storage blocked */ }
  } catch (e) {
    if (e.kind === 'network') return showFatal('No connection to GitHub', describeError(e), connect);
    return renderLogin(app, { error: e, onSuccess: connect });
  }
  let base;
  try {
    base = await loadRepoState(state.api, state.cfg.branch);
  } catch (e) {
    return showFatal('Could not load the site content', describeError(e), connect);
  }
  await restoreWorkingCopy(base);
  if (base.migratedFrom) {
    state.baseJson = '(upgraded)'; // force a save of the upgraded format on the next publish
    toast(`Content was upgraded from format version ${base.migratedFrom} to the current one. Publish once to save it.`, { timeout: 9000 });
  }
  renderShell(app, { onLogout: logout, onRefresh: refreshFromGitHub });
  window.addEventListener('hashchange', route);
  await route();
  app.removeAttribute('aria-busy');
}

async function restoreWorkingCopy(base) {
  let working = null;
  try { working = await store.getWorking(); await loadPendingFromStore(); } catch (e) { console.warn('Autosave unavailable', e); }
  if (!working?.doc) { await resetToBase(base, { keepWorking: state.pending.size ? { doc: base.doc } : null }); return; }
  if (working.baseSha === base.headSha) {
    await resetToBase(base, { keepWorking: working });
    if (isDirty()) toast('Your unpublished edits were restored from this browser.', { kind: 'success' });
    return;
  }
  // Saved edits were made on an older version of the site (it changed on GitHub since).
  const choice = await openDialog({
    title: 'The site changed since your last edits',
    dismissable: false,
    content: h('div',
      h('p', 'You have unpublished edits saved in this browser, but the site on GitHub was changed after you made them (for example from another device, or by a restore).'),
      h('ul.plain',
        h('li', h('b', 'Keep my edits: '), 'continue with your edits. Publishing will replace the newer content changes with yours.'),
        h('li', h('b', 'Load the latest: '), 'discard your unpublished edits and start from what is on GitHub now.')),
      h('p.muted', 'You can download a backup of your edits first, so nothing is lost.')),
    buttons: [
      { label: 'Download backup', value: 'backup', onClick: () => { downloadBackup(working.doc); return false; } },
      { label: 'Load the latest', value: 'latest' },
      { label: 'Keep my edits', value: 'keep', kind: 'primary' },
    ],
  });
  if (choice === 'keep') await resetToBase(base, { keepWorking: working });
  else await resetToBase(base);
  await flushSave();
}

/** Reload content from GitHub (after a conflict, or on request). Unpublished edits are discarded. */
export async function refreshFromGitHub({ keepEdits = false } = {}) {
  const base = await loadRepoState(state.api, state.cfg.branch);
  if (keepEdits) await resetToBase(base, { keepWorking: { doc: state.doc, deletions: [...state.deletions] } });
  else await resetToBase(base);
  await flushSave();
  await route();
}

async function logout() {
  const dirty = isDirty();
  const choice = await openDialog({
    title: 'Log out',
    content: h('div',
      h('p', 'Logging out removes your GitHub token from this browser. You will need to paste it again to log in.'),
      dirty && h('p', 'You have unpublished edits. They stay saved in this browser unless you choose to delete them.')),
    buttons: [
      { label: 'Cancel', value: null },
      dirty && { label: 'Log out and delete edits', value: 'wipe', kind: 'danger' },
      { label: 'Log out', value: 'keep', kind: 'primary' },
    ].filter(Boolean),
  });
  if (!choice) return;
  await flushSave();
  if (choice === 'wipe') await store.clearAll();
  clearToken();
  location.hash = '';
  location.reload();
}

function showFatal(title, message, retry) {
  app.replaceChildren(h('div.center-card',
    h('h1', title), h('p', message),
    h('div.btn-row',
      h('button.btn.btn--primary', { type: 'button', onclick: retry }, 'Try again'),
      h('button.btn.btn--ghost', { type: 'button', onclick: () => { clearToken(); location.reload(); } }, 'Log out'))));
}

window.addEventListener('beforeunload', (e) => {
  if (state.doc && state.base) {
    flushSave();
    // Edits are autosaved in the browser, so leaving is safe; only warn while a save is in flight.
    if (saveStatus === 'saving') { e.preventDefault(); e.returnValue = ''; }
  }
});

if (!getToken()) renderLogin(app, { onSuccess: connect });
else connect();
