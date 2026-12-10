// Atomic publishing: every publish is ONE commit made with the Git Data API.
//   blobs (Base64 for binaries) → tree with base_tree = current tree (keeps CNAME etc.) → commit → move branch.
// Before anything is written, the branch head is compared with the commit the admin loaded (conflict protection).
import { bytesToBase64, base64ToBytes, bytesEqual, gitBlobSha, textToBytes } from './base64.js';
import { GitHubError } from './github-api.js';
import { validateContent } from '../../js/shared/validate.js';
import { CONTENT_PATH, VERSION_PATH, serializeContent } from './repo.js';
import { generatedEntries } from './generated.js';

export class ConflictError extends Error {
  constructor(remoteSha, baseSha) {
    super('The site was changed on GitHub after you opened the admin panel (for example from another device).');
    this.name = 'ConflictError'; this.remoteSha = remoteSha; this.baseSha = baseSha;
  }
}
export class ValidationError extends Error {
  constructor(result) { super(`Content has ${result.errors.length} error(s). Fix them before publishing.`); this.name = 'ValidationError'; this.result = result; }
}
export class VerifyError extends Error {
  constructor(path) { super(`"${path}" did not arrive on GitHub byte-for-byte identical. Nothing was published; please retry.`); this.name = 'VerifyError'; this.path = path; }
}

const isSafePath = (p) => typeof p === 'string' && /^assets\/[a-z]+\/[A-Za-z0-9._-]+$/.test(p) && !p.includes('..');

/**
 * @param {object} o
 * @param {import('./github-api.js').GitHub} o.api
 * @param {string} o.branch
 * @param {string} o.baseSha    commit the admin loaded; publishing is refused if the branch moved
 * @param {object} o.doc        working content.json
 * @param {{path:string, bytes:Uint8Array}[]} [o.files]   new/replaced uploads
 * @param {string[]} [o.deletePaths]                       uploads to remove (only under assets/)
 * @param {string} [o.message]
 * @param {(step:{stage:string, done?:number, total?:number, path?:string})=>void} [o.onProgress]
 * @param {boolean} [o.verify]  read every uploaded blob back and compare bytes (default true)
 * @returns {Promise<{commitSha:string, treeSha:string, publishId:string}>}
 */
export async function publish({ api, branch, baseSha, doc, files = [], deletePaths = [], message, onProgress = () => {}, verify = true }) {
  onProgress({ stage: 'validate' });
  const result = validateContent(doc);
  if (!result.ok) throw new ValidationError(result);
  for (const f of files) if (!isSafePath(f.path)) throw new Error(`Refusing to upload to unsafe path "${f.path}".`);
  for (const p of deletePaths) if (!isSafePath(p)) throw new Error(`Refusing to delete "${p}" (only uploaded files under assets/ can be deleted).`);

  onProgress({ stage: 'check' });
  const remoteSha = await api.getBranchHead(branch);
  if (remoteSha !== baseSha) throw new ConflictError(remoteSha, baseSha);
  const baseCommit = await api.getCommit(baseSha);

  const publishId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const out = structuredClone(doc);
  out.updatedAt = new Date().toISOString();
  const tree = [];

  // 1) binary uploads as Base64 blobs, each verified
  let done = 0;
  for (const f of files) {
    onProgress({ stage: 'upload', done, total: files.length, path: f.path });
    const bytes = f.bytes instanceof Uint8Array ? f.bytes : new Uint8Array(f.bytes);
    const blob = await api.createBlob(bytesToBase64(bytes), 'base64');
    if (verify) await verifyBlob(api, blob.sha, bytes, f.path);
    tree.push({ path: f.path, mode: '100644', type: 'blob', sha: blob.sha });
    done++;
  }
  onProgress({ stage: 'upload', done, total: files.length });

  // 2) content.json + version.json (text, sent as Base64 of UTF-8 so nothing is re-encoded)
  onProgress({ stage: 'content' });
  for (const [path, text] of [[CONTENT_PATH, serializeContent(out)], [VERSION_PATH, JSON.stringify({ publishId, publishedAt: out.updatedAt }, null, 2) + '\n']]) {
    const bytes = textToBytes(text);
    const blob = await api.createBlob(bytesToBase64(bytes), 'base64');
    if (verify) await verifyBlob(api, blob.sha, bytes, path);
    tree.push({ path, mode: '100644', type: 'blob', sha: blob.sha });
  }
  const uploading = new Set(files.map((f) => f.path));
  for (const p of deletePaths) if (!uploading.has(p)) tree.push({ path: p, mode: '100644', type: 'blob', sha: null });
  // share pages, sitemap, robots Sitemap line, Open Graph blocks — generated from this content
  onProgress({ stage: 'share' });
  tree.push(...await generatedEntries(api, baseCommit.tree.sha, out, { verify }));

  // 3) one tree on top of the current tree, 4) one commit, 5) fast-forward the branch (never force)
  onProgress({ stage: 'commit' });
  const newTree = await api.createTree(baseCommit.tree.sha, tree);
  const commit = await api.createCommit(message || 'Update content from admin panel', newTree.sha, [baseSha]);
  try {
    await api.updateBranch(branch, commit.sha);
  } catch (e) {
    if (e instanceof GitHubError && e.kind === 'conflict') throw new ConflictError(await api.getBranchHead(branch).catch(() => '?'), baseSha);
    throw e;
  }
  onProgress({ stage: 'done' });
  return { commitSha: commit.sha, treeSha: newTree.sha, publishId, doc: out };
}

/** Check GitHub stored exactly these bytes: compare the git SHA, then read the blob back and compare bytes. */
export async function verifyBlob(api, sha, bytes, path) {
  if (await gitBlobSha(bytes) !== sha) throw new VerifyError(path);
  const back = await api.getBlob(sha);
  const got = back.encoding === 'base64' ? base64ToBytes(back.content) : textToBytes(back.content);
  if (!bytesEqual(got, bytes)) throw new VerifyError(path);
}
