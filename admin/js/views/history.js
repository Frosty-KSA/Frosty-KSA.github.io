// Version history: every publish that changed the content. Restore = a new commit; nothing is ever erased.
import { h, icon } from '../../../js/shared/dom.js';
import { state, isDirty, notify } from '../state.js';
import { listContentHistory, restoreVersion } from '../restore.js';
import { loadRepoState } from '../repo.js';
import { ConflictError } from '../publish.js';
import { describeError } from '../github-api.js';
import { watchDeploy } from '../deploy-status.js';
import { openDialog } from '../ui/dialog.js';
import { toast } from '../ui/toast.js';
import { downloadBackup, conflictDialog } from '../publish-ui.js';
import { refreshFromGitHub } from '../app.js';

const fmtDate = (iso) => (iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '');

async function restore(c) {
  const dirty = isDirty();
  const ok = await openDialog({
    title: 'Restore this version?',
    content: h('div',
      h('p', `The site content and files go back to how they were on ${fmtDate(c.date)}.`),
      h('ul.plain',
        h('li', 'This is saved as a new version — nothing is deleted from history, so you can undo it by restoring a newer version.'),
        h('li', 'Only content and uploaded files change. The site’s design and code stay as they are now.')),
      dirty && h('p.warn', icon('alert'), ' You have unpublished edits. They will be discarded. Download a backup first if you want to keep them.')),
    buttons: [
      dirty && { label: 'Download backup', value: 'backup', onClick: () => { downloadBackup(); return false; } },
      { label: 'Cancel', value: false },
      { label: 'Restore', value: true, kind: 'primary' },
    ].filter(Boolean),
  });
  if (ok !== true) return false;
  const t = toast('Restoring…', { timeout: 0 });
  try {
    const r = await restoreVersion({ api: state.api, branch: state.cfg.branch, baseSha: state.base.headSha, targetSha: c.sha, message: `Restore content from ${fmtDate(c.date)} (${c.sha.slice(0, 7)})` });
    t.remove();
    await refreshFromGitHub(); // reloads content and redraws this page
    toast('Restored. GitHub Pages is updating the live site.', { kind: 'success' });
    state.lastPublish = { commitSha: r.commitSha, deploy: { state: 'waiting', message: '' } };
    notify();
    watchDeploy(state.api, r.commitSha, { onUpdate: (u) => { state.lastPublish.deploy = u; notify(); } }).catch(() => {});
    return true;
  } catch (e) {
    t.remove();
    if (e instanceof ConflictError) { await conflictDialog(); return false; }
    await openDialog({ title: 'Restore failed — nothing was changed', content: describeError(e) });
    return false;
  }
}

export async function render() {
  const list = h('ol.history');
  const more = h('button.btn.btn--ghost', { type: 'button' }, 'Load older versions');
  const status = h('p.muted', 'Loading history…');
  let page = 1;
  const load = async () => {
    more.disabled = true;
    try {
      const commits = await listContentHistory(state.api, state.cfg.branch, { page, perPage: 30 });
      status.hidden = true;
      for (const c of commits) {
        const current = c.sha === state.base.headSha || (page === 1 && list.children.length === 0);
        const [title, ...rest] = c.message.split('\n');
        list.append(h('li.history__item',
          h('div.history__main',
            h('span.history__date', fmtDate(c.date), current && h('span.chip.chip--published', 'live now')),
            h('span.history__msg', title),
            rest.filter((l) => l.trim()).length > 0 && h('details', h('summary', 'Details'), h('pre.history__body', rest.join('\n').trim()))),
          h('div.btn-row',
            c.url && h('a.btn.btn--sm.btn--ghost', { href: c.url, target: '_blank', rel: 'noopener' }, 'On GitHub'),
            h('button.btn.btn--sm.btn--ghost', { type: 'button', onclick: async () => {
              try { downloadBackup((await loadRepoState(state.api, state.cfg.branch, c.sha)).doc); } catch (e) { toast(describeError(e), { kind: 'error' }); }
            } }, 'Download'),
            !current && h('button.btn.btn--sm', { type: 'button', onclick: () => restore(c) }, icon('history'), 'Restore'))));
      }
      more.hidden = commits.length < 30;
      if (!list.children.length) { status.hidden = false; status.textContent = 'No versions yet.'; }
      page++;
    } catch (e) {
      status.hidden = false; status.textContent = `Could not load history: ${describeError(e)}`;
    }
    more.disabled = false;
  };
  more.onclick = load;
  load();
  return h('div.view',
    h('div.view__head', h('h1', 'History')),
    h('p.muted', 'Every publish is a version. Restoring brings back the content and files of that version as a new version, so nothing is ever lost.'),
    status, list, more);
}
