// Version history and non-destructive restore.
// Restore = a NEW commit on top of the current branch whose content.json and assets/ equal an older commit's.
// Site code is never touched; nothing is force-pushed; history is never rewritten.
import { CONTENT_PATH, VERSION_PATH } from './repo.js';
import { ConflictError } from './publish.js';
import { GitHubError } from './github-api.js';
import { bytesToBase64, textToBytes, base64ToBytes } from './base64.js';
import { generatedEntries } from './generated.js';

/** Commits that changed content.json (newest first): [{sha, message, date, author, url}] */
export async function listContentHistory(api, branch, { perPage = 30, page = 1 } = {}) {
  const list = await api.listCommits({ branch, path: CONTENT_PATH, perPage, page });
  return (list || []).map((c) => ({
    sha: c.sha,
    message: c.commit?.message || '',
    date: c.commit?.committer?.date || c.commit?.author?.date || '',
    author: c.commit?.author?.name || c.author?.login || '',
    url: c.html_url || '',
  }));
}

const isContentPath = (p) => p === CONTENT_PATH || (p.startsWith('assets/') && !p.endsWith('.gitkeep'));

/**
 * Restore content (content.json + assets/**) as it was at `targetSha`.
 * @returns {Promise<{commitSha:string, changed:number}>}
 */
export async function restoreVersion({ api, branch, baseSha, targetSha, message }) {
  const head = await api.getBranchHead(branch);
  if (head !== baseSha) throw new ConflictError(head, baseSha);
  const [headCommit, targetCommit] = await Promise.all([api.getCommit(head), api.getCommit(targetSha)]);
  const [headTree, targetTree] = await Promise.all([api.getTree(headCommit.tree.sha, true), api.getTree(targetCommit.tree.sha, true)]);
  if (headTree.truncated || targetTree.truncated) throw new Error('The repository is too large to restore automatically. Use the backup plan in the README.');

  const pick = (t) => new Map((t.tree || []).filter((e) => e.type === 'blob' && isContentPath(e.path)).map((e) => [e.path, e.sha]));
  const now = pick(headTree); const then = pick(targetTree);
  if (!then.has(CONTENT_PATH)) throw new Error('That version has no content.json to restore.');

  const entries = [];
  for (const [path, sha] of then) if (now.get(path) !== sha) entries.push({ path, mode: '100644', type: 'blob', sha });
  for (const path of now.keys()) if (!then.has(path)) entries.push({ path, mode: '100644', type: 'blob', sha: null });
  // new publishId so visitors' browsers fetch the restored content immediately
  const publishId = `restore-${Date.now().toString(36)}`;
  const publishedAt = new Date().toISOString();
  const version = JSON.stringify({ publishId, publishedAt }, null, 2) + '\n';
  const vblob = await api.createBlob(bytesToBase64(textToBytes(version)), 'base64');
  entries.push({ path: VERSION_PATH, mode: '100644', type: 'blob', sha: vblob.sha });
  // share pages / sitemap / OG blocks must match the restored content
  const restored = JSON.parse(new TextDecoder().decode(base64ToBytes(((await api.getBlob(then.get(CONTENT_PATH))).content || '').replace(/\s/g, ''))));
  const gen = await generatedEntries(api, headCommit.tree.sha, restored);

  const tree = await api.createTree(headCommit.tree.sha, [...entries, ...gen]);
  const commit = await api.createCommit(message || `Restore content from ${targetSha.slice(0, 7)}`, tree.sha, [head]);
  try {
    await api.updateBranch(branch, commit.sha);
  } catch (e) {
    if (e instanceof GitHubError && e.kind === 'conflict') throw new ConflictError('?', baseSha);
    throw e;
  }
  return { commitSha: commit.sha, changed: entries.length - 1, publishId, publishedAt };
}
