// Publish dialog: checks → summary → one atomic commit with progress → deploy status. Errors keep all edits + Retry.
import { h, icon } from '../../js/shared/dom.js';
import { validateContent } from '../../js/shared/validate.js';
import { state, isDirty, changeSummary, flushSave, notify, resetToBase } from './state.js';
import { publish, ConflictError, ValidationError, VerifyError } from './publish.js';
import { loadRepoState, serializeContent } from './repo.js';
import { describeError, TOKEN_HELP_URL } from './github-api.js';
import { watchDeploy, liveChecker, adminOnPublishedSite } from './deploy-status.js';
import { describePath } from './paths.js';
import { openDialog } from './ui/dialog.js';
import { toast } from './ui/toast.js';
import { refreshFromGitHub } from './app.js';

let busy = false;

export function downloadBackup(doc = state.doc) {
  const a = h('a', { href: URL.createObjectURL(new Blob([serializeContent(doc)], { type: 'application/json' })), download: `content-backup-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.json` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

function issueList(list, kind) {
  return h(`ul.issues.issues--${kind}`, list.map((e) => {
    const { place, route } = describePath(state.doc, e.path);
    return h('li', h('a', { href: `#/${route}`, onclick: (ev) => ev.target.closest('dialog')?.close() }, place), h('span', e.msg));
  }));
}

export async function openPublish() {
  if (busy) return;
  await flushSave();
  if (!isDirty()) { toast('Nothing to publish — the site already matches your edits.'); return; }
  const result = validateContent(state.doc);
  if (!result.ok) {
    await openDialog({
      title: `Fix ${result.errors.length} problem${result.errors.length === 1 ? '' : 's'} before publishing`, wide: true,
      content: h('div', h('p', 'Publishing is blocked so the live site never breaks. Click an item to go to it.'), issueList(result.errors, 'error'),
        result.warnings.length ? [h('h3', 'Warnings (do not block publishing)'), issueList(result.warnings, 'warn')] : null),
      buttons: [{ label: 'OK', value: true, kind: 'primary' }],
    });
    return;
  }
  const message = h('input.input', { type: 'text', value: 'Update content from admin panel', maxlength: 120 });
  const go = await openDialog({
    title: 'Publish to the live site', wide: true,
    content: h('div',
      h('p', 'These changes will go live in one step (one commit). GitHub Pages usually updates the site within a minute or two.'),
      h('ul.changes', changeSummary().map((c) => h('li', icon('check'), c))),
      result.warnings.length ? [h('h3', 'Warnings'), issueList(result.warnings, 'warn')] : null,
      h('label.field', h('span.field__label', 'Note for the version history (optional)'), message)),
    buttons: [{ label: 'Cancel', value: false }, { label: 'Publish now', value: true, kind: 'primary', autofocus: true }],
  });
  if (go) await runPublish(message.value.trim() || 'Update content from admin panel');
}

const STAGES = [['validate', 'Checking content'], ['check', 'Checking nobody else changed the site'], ['upload', 'Uploading files'], ['content', 'Saving content'], ['share', 'Updating link previews and sitemap'], ['commit', 'Publishing (one commit)']];

async function runPublish(message) {
  busy = true;
  const steps = new Map(STAGES.map(([k, label]) => [k, h('li', { dataset: { state: 'todo' } }, h('span.step__dot'), h('span.step__label', label))]));
  const detail = h('p.muted.mono', '');
  const progress = h('div', h('ol.steps', [...steps.values()]), detail);
  let closeProgress;
  const dlgPromise = openDialog({ title: 'Publishing…', content: (close) => { closeProgress = close; return progress; }, buttons: [], dismissable: false });
  const order = STAGES.map(([k]) => k);
  const onProgress = (p) => {
    const at = order.indexOf(p.stage);
    order.forEach((k, i) => { steps.get(k).dataset.state = i < at || p.stage === 'done' ? 'done' : i === at ? 'active' : 'todo'; });
    detail.textContent = p.stage === 'upload' && p.total ? `${p.done} / ${p.total} file(s)${p.path ? ` · ${p.path.split('/').pop()}` : ''}` : '';
  };
  try {
    const files = [];
    for (const [path, f] of state.pending) files.push({ path, bytes: new Uint8Array(await f.blob.arrayBuffer()) });
    const r = await publish({
      api: state.api, branch: state.cfg.branch, baseSha: state.base.headSha, doc: state.doc,
      files, deletePaths: [...state.deletions], message: `${message}\n\n${changeSummary().map((c) => `- ${c}`).join('\n')}`, onProgress,
    });
    closeProgress(true); await dlgPromise;
    const base = await loadRepoState(state.api, state.cfg.branch, r.commitSha).catch(() => null);
    if (base) { await resetToBase(base); await flushSave(); }
    else await refreshFromGitHub();
    toast('Published. GitHub Pages is now updating the live site.', { kind: 'success' });
    startDeployWatch({ commitSha: r.commitSha, publishId: r.publishId, publishedAt: r.doc.updatedAt });
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } catch (e) {
    closeProgress?.(false); await dlgPromise;
    await handleError(e, message);
  } finally {
    busy = false;
  }
}

async function handleError(e, message) {
  console.error(e);
  if (e instanceof ConflictError) return conflictDialog();
  if (e instanceof ValidationError) return openPublish();
  const isToken = e.kind === 'auth' || e.kind === 'permission';
  const choice = await openDialog({
    title: 'Publishing failed — nothing was changed on the site',
    content: h('div',
      h('p', e instanceof VerifyError ? e.message : describeError(e)),
      isToken && h('p', h('a', { href: TOKEN_HELP_URL, target: '_blank', rel: 'noopener' }, 'How to create or fix your GitHub token')),
      h('p.muted', 'Your edits and files are still saved in this browser.')),
    buttons: [{ label: 'Download backup', value: 'backup', onClick: () => { downloadBackup(); return false; } }, { label: 'Close', value: null }, { label: 'Retry', value: 'retry', kind: 'primary', autofocus: true }],
  });
  if (choice === 'retry') await runPublish(message);
}

/** Show deploy progress in the top bar after a publish or restore. */
export function startDeployWatch({ commitSha, publishId, publishedAt }) {
  state.lastPublish = { commitSha, deploy: { state: 'waiting', message: 'Waiting for GitHub Pages…' } };
  notify();
  watchDeploy(state.api, commitSha, {
    since: publishedAt,
    checkLive: liveChecker(publishId, { sameSite: adminOnPublishedSite(state.cfg, state.doc) }),
    onUpdate: (u) => {
      if (state.lastPublish?.commitSha !== commitSha) return; // a newer publish took over
      const was = state.lastPublish.deploy.state;
      state.lastPublish.deploy = u; notify();
      if (u.state === 'built' && was !== 'built') toast('The live site is updated.', { kind: 'success' });
      if (u.state === 'errored') toast(`GitHub Pages build failed: ${u.message}`, { kind: 'error', timeout: 0 });
    },
  }).catch((e) => console.warn('Deploy status', e));
}

export async function conflictDialog() {
  const choice = await openDialog({
    title: 'The site was changed somewhere else',
    dismissable: false,
    content: h('div',
      h('p', 'The site on GitHub changed after you opened the admin panel (for example from another device, a restore, or an edit on github.com). Nothing was published, so nothing was overwritten.'),
      h('ul.plain',
        h('li', h('b', 'Load the latest: '), 'discard your unpublished edits and continue from the newest version.'),
        h('li', h('b', 'Keep my edits: '), 'keep your edits on top of the newest version. When you publish, your content replaces the other change.')),
      h('p.muted', 'Download a backup first if you are not sure.')),
    buttons: [
      { label: 'Download backup', value: 'backup', onClick: () => { downloadBackup(); return false; } },
      { label: 'Cancel', value: null },
      { label: 'Load the latest', value: 'latest' },
      { label: 'Keep my edits', value: 'keep', kind: 'primary' },
    ],
  });
  if (choice === 'latest') { await refreshFromGitHub(); toast('Loaded the latest version from GitHub.'); }
  if (choice === 'keep') { await refreshFromGitHub({ keepEdits: true }); toast('Your edits now sit on top of the latest version. Review them, then publish.'); }
}
