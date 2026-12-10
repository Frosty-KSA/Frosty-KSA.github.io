// Dashboard: what is unpublished, what still needs filling in, repo size, quick links.
import { h, icon } from '../../../js/shared/dom.js';
import { validateContent } from '../../../js/shared/validate.js';
import { REPO_WARN_BYTES } from '../../../js/shared/schema.js';
import { state, isDirty, changeSummary } from '../state.js';
import { describePath } from '../paths.js';
import { fmtBytes } from '../upload.js';
import { unusedAssets } from '../ui/cleanup.js';
import { assetSize } from '../ui/asset-picker.js';
import { siteUrl } from '../config.js';

/** Every localized text still containing [PLACEHOLDER…], with where it is. */
export function findPlaceholders(doc) {
  const out = [];
  const walk = (v, path) => {
    if (v && typeof v === 'object' && !Array.isArray(v) && typeof v.en === 'string') {
      if (/\[PLACEHOLDER/i.test(v.en)) out.push(path);
      return;
    }
    if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${path}[${i}]`));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) walk(x, path ? `${path}.${k}` : k);
  };
  walk(doc, '');
  return out;
}

export function render({ go }) {
  const doc = state.doc;
  const dirty = isDirty();
  const v = validateContent(doc);
  const ph = findPlaceholders(doc).filter((p) => !p.startsWith('assets'));
  const missingAlt = Object.entries(doc.assets || {}).filter(([p, a]) => a.kind === 'image' && !a.alt?.en);
  const projects = doc.projects || [];
  const count = (s) => projects.filter((p) => p.status === s).length;
  const repoKb = state.repoInfo?.size || 0;
  const repoBytes = repoKb * 1024;

  const card = (title, body, cls = '') => h(`section.panel${cls}`, h('h2.panel__title', title), h('div.panel__body', body));
  const stat = (n, label, route) => h('a.stat', { href: `#/${route}` }, h('span.stat__n', String(n)), h('span.stat__l', label));
  const place = (p, msg) => { const d = describePath(doc, p); return h('li', h('a', { href: `#/${d.route}` }, d.place), msg && h('span.muted', msg)); };

  return h('div.view',
    h('div.view__head', h('h1', 'Dashboard'), h('div.btn-row',
      h('button.btn', { type: 'button', onclick: () => go('projects') }, icon('plus'), 'Projects'),
      h('a.btn.btn--ghost', { href: '../print.html?preview=1', target: '_blank', rel: 'noopener', title: 'Printable portfolio, including unpublished edits' }, icon('file'), 'Portfolio PDF'),
      h('a.btn.btn--ghost', { href: siteUrl(''), target: '_blank', rel: 'noopener' }, icon('external'), 'Live site'))),
    h('div.stats',
      stat(count('published'), 'Published projects', 'projects'),
      stat(count('draft'), 'Drafts', 'projects'),
      stat(count('hidden'), 'Hidden', 'projects'),
      stat(projects.filter((p) => p.featured && p.status === 'published').length, 'Featured on home', 'projects')),
    h('div.grid-2',
      card('Unpublished changes', dirty
        ? [h('ul.changes', changeSummary().map((c) => h('li', icon('dots'), c))), h('p.muted', 'Saved in this browser. Press Publish to put them live, or Preview to check them first.')]
        : h('p', icon('check'), ' Everything is published. The live site matches the admin panel.')),
      card(`Needs filling in (${ph.length + missingAlt.length})`, ph.length || missingAlt.length
        ? h('ul.todo', ph.slice(0, 40).map((p) => place(p, '')), missingAlt.map(([p]) => h('li', h('a', { href: '#/media' }, `Image ${p.split('/').pop()}`), h('span.muted', 'needs alt text'))))
        : h('p', 'No placeholders left.'))),
    !v.ok && card(`Problems that block publishing (${v.errors.length})`, h('ul.todo', v.errors.map((e) => place(e.path, e.msg))), '.panel--error'),
    v.warnings.length > 0 && card(`Warnings (${v.warnings.length})`, h('ul.todo', v.warnings.map((e) => place(e.path, e.msg)))),
    h('div.grid-2',
      card('Repository', [
        h('p', `Size on GitHub: about ${fmtBytes(repoBytes)} (updated by GitHub a few minutes after publishing).`),
        h('div.meter', { role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': 1024, 'aria-valuenow': Math.round(repoBytes / 1048576), 'aria-label': 'Repository size' },
          h('span', { style: { width: `${Math.min(100, (repoBytes / (1024 * 1048576)) * 100)}%` } })),
        h('p.muted', 'GitHub Pages sites should stay under 1 GB. Delete unused files in Media to free space.'),
        unusedLine(),
        repoBytes > REPO_WARN_BYTES && h('p.warn', icon('alert'), ' The repository is getting large. Remove unused or oversized files.'),
      ]),
      card('Connection', [
        h('p', 'Editing ', h('b', `${state.cfg.owner}/${state.cfg.repo}`), ` · branch ${state.cfg.branch}`),
        state.pagesAccess === 'missing-permission' && h('p.warn', icon('alert'), ' Your token cannot read GitHub Pages status, so deploy progress will not be shown. Add “Pages: Read” to the token to see it.'),
        state.pagesAccess === 'disabled' && h('p.warn', icon('alert'), ' GitHub Pages does not seem to be enabled for this repository.'),
        statsLine(),
      ])));
}

/** GoatCounter: link to the statistics dashboard, or where to turn it on. */
function statsLine() {
  const code = state.doc.settings?.analytics?.goatcounterCode;
  if (!code) return h('p.muted', 'Visitor statistics are off. ', h('a', { href: '#/settings' }, 'Set up GoatCounter in Settings'), '.');
  return h('p', h('a.btn.btn--ghost', { href: `https://${code}.goatcounter.com`, target: '_blank', rel: 'noopener' }, icon('external'), 'Visitor statistics (GoatCounter)'));
}

/** "N unused files (size)" + a button that opens the clean-up list (deletion is confirmed there). */
function unusedLine() {
  const unused = unusedAssets();
  if (!unused.length) return h('p', icon('check'), ' No unused files.');
  const bytes = unused.reduce((n, p) => n + assetSize(p), 0);
  return h('p.unused-line', icon('alert'), ` ${unused.length} uploaded file${unused.length === 1 ? ' is' : 's are'} not used anywhere (${fmtBytes(bytes)}). `,
    h('button.btn.btn--sm', { type: 'button', onclick: async () => { const { cleanUp } = await import('./media.js'); await cleanUp(() => dispatchEvent(new HashChangeEvent('hashchange'))); } }, 'Review unused files…'));
}
