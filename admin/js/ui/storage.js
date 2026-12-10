// Dashboard "Storage" card: what the uploaded files take up now and after the next publish, by type, largest files,
// files over the 25 MB advice, and GitHub's own repository figure (which also counts history).
import { h, icon } from '../../../js/shared/dom.js';
import { REPO_WARN_BYTES } from '../../../js/shared/schema.js';
import { state } from '../state.js';
import { fmtBytes } from '../upload.js';

export const PAGES_LIMIT = 1024 * 1048576;   // GitHub Pages: published site up to 1 GB
export const BIG_FILE = 25 * 1048576;        // above this the upload dialog already suggests compressing
const GROUPS = [['img', 'Images'], ['models', '3D models'], ['docs', 'PDF documents'], ['cv', 'CV'], ['data', 'Chart data (CSV)']];
const groupOf = (path) => (GROUPS.find(([g]) => path.split('/')[1] === g) || ['other'])[0];

/**
 * Pure summary for tests: live files, minus deletions, plus pending uploads (a pending file replaces a live one).
 * @param {Map<string,{size:number}>} live @param {Map<string,{size:number}>} pending @param {Set<string>} deletions
 */
export function storageSummary(live, pending, deletions) {
  const now = new Map([...live].map(([p, v]) => [p, v.size || 0]));
  const next = new Map(now);
  for (const p of deletions) next.delete(p);
  for (const [p, v] of pending) next.set(p, v.size || 0);
  const total = (m) => [...m.values()].reduce((a, b) => a + b, 0);
  const groups = [...GROUPS, ['other', 'Other']].map(([g, label]) => {
    const files = [...next].filter(([p]) => groupOf(p) === g);
    return { id: g, label, count: files.length, bytes: files.reduce((a, [, s]) => a + s, 0) };
  }).filter((g) => g.count);
  const largest = [...next].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([path, bytes]) => ({ path, bytes }));
  return {
    liveBytes: total(now), nextBytes: total(next),
    addBytes: [...pending].reduce((a, [, v]) => a + (v.size || 0), 0),
    removeBytes: [...deletions].filter((p) => now.has(p) && !pending.has(p)).reduce((a, p) => a + now.get(p), 0),
    groups, largest, big: [...next].filter(([, s]) => s > BIG_FILE).map(([path, bytes]) => ({ path, bytes })),
  };
}

const meter = (bytes, label) => h('div.meter', { role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': 1024, 'aria-valuenow': Math.round(bytes / 1048576), 'aria-label': label },
  h('span', { style: { width: `${Math.min(100, (bytes / PAGES_LIMIT) * 100)}%` } }));

/** Body of the dashboard card. */
export function storageBody() {
  const s = storageSummary(state.base?.assets || new Map(), state.pending, state.deletions);
  const repoBytes = (state.repoInfo?.size || 0) * 1024;
  const changes = s.addBytes || s.removeBytes;
  return [
    h('p', h('b', fmtBytes(s.nextBytes)), ` of uploaded files${changes ? ' after your next publish' : ''} (GitHub Pages allows about 1 GB in total).`),
    meter(s.nextBytes, 'Uploaded files'),
    changes && h('p.muted', `Live now: ${fmtBytes(s.liveBytes)}.`, s.addBytes ? ` +${fmtBytes(s.addBytes)} to upload.` : '', s.removeBytes ? ` −${fmtBytes(s.removeBytes)} to delete.` : ''),
    s.groups.length > 0 && h('table.size-table', h('caption.sr-only', 'Uploaded files by type'),
      h('thead', h('tr', h('th', { scope: 'col' }, 'Type'), h('th', { scope: 'col' }, 'Files'), h('th', { scope: 'col' }, 'Size'))),
      h('tbody', s.groups.map((g) => h('tr', h('th', { scope: 'row' }, g.label), h('td', String(g.count)), h('td', fmtBytes(g.bytes)))))),
    s.largest.length > 0 && h('details.size-largest', h('summary', 'Largest files'),
      h('ol', s.largest.map((f) => h('li', h('a', { href: '#/media' }, f.path.split('/').pop()), h('span.muted', ` ${fmtBytes(f.bytes)}`))))),
    ...s.big.map((f) => h('p.warn', icon('alert'), ` ${f.path.split('/').pop()} is ${fmtBytes(f.bytes)}. Files over 25 MB slow the site down; consider a smaller version.`)),
    s.nextBytes > REPO_WARN_BYTES && h('p.warn', icon('alert'), ' The site is getting close to the 1 GB limit. Remove unused or oversized files.'),
    repoBytes > 0 && h('p.muted', `Whole repository on GitHub, including the history of old versions: about ${fmtBytes(repoBytes)}. GitHub updates this number a few minutes after publishing. Deleted files stay in the history (that is what makes Restore possible), so this number does not go down when you delete files.`),
    repoBytes > 5 * 1024 * 1048576 && h('p.warn', icon('alert'), ' The repository history is above 5 GB, which GitHub asks people to avoid. See the README section “Repository size”.'),
  ];
}
