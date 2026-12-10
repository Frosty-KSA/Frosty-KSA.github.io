// Reads the live content from GitHub: branch head, content.json (migrated) and the list of uploaded files.
import { base64ToBytes, bytesToText } from './base64.js';
import { migrate } from '../../js/shared/migrate.js';

export const CONTENT_PATH = 'data/content.json';
export const VERSION_PATH = 'data/version.json';
export const ASSETS_DIR = 'assets/';

/**
 * Load everything the admin needs at one commit (default: the branch head).
 * Returns { headSha, treeSha, doc, migratedFrom, assets: Map<path, {sha, size}>, truncated }.
 */
export async function loadRepoState(api, branch, atSha = null) {
  const headSha = atSha || await api.getBranchHead(branch);
  const commit = await api.getCommit(headSha);
  const tree = await api.getTree(commit.tree.sha, true);
  const entries = tree.tree || [];
  const contentEntry = entries.find((e) => e.path === CONTENT_PATH && e.type === 'blob');
  if (!contentEntry) throw new Error(`${CONTENT_PATH} was not found in the repository.`);
  const blob = await api.getBlob(contentEntry.sha);
  const raw = blob.encoding === 'base64' ? bytesToText(base64ToBytes(blob.content)) : blob.content;
  let parsed;
  try { parsed = JSON.parse(raw); } catch (e) { throw new Error(`${CONTENT_PATH} on GitHub is not valid JSON: ${e.message}`); }
  const { doc, from, applied } = migrate(parsed);
  const assets = new Map(entries
    .filter((e) => e.type === 'blob' && e.path.startsWith(ASSETS_DIR) && !e.path.endsWith('.gitkeep'))
    .map((e) => [e.path, { sha: e.sha, size: e.size || 0 }]));
  return { headSha, treeSha: commit.tree.sha, doc, migratedFrom: applied.length ? from : null, assets, truncated: !!tree.truncated };
}

/** Serialize content.json exactly as the site expects it (stable formatting keeps diffs readable). */
export function serializeContent(doc) {
  return JSON.stringify(doc, null, 2) + '\n';
}
