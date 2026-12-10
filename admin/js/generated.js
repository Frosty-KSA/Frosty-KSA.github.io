// Turns the generated share pages / sitemap / robots / OG blocks (js/shared/share.js) into tree entries for one
// commit. Only files whose bytes change are uploaded; each upload is verified by reading it back.
import { generatedFiles, siteBase } from '../../js/shared/share.js';
import { bytesToBase64, base64ToBytes, textToBytes, gitBlobSha } from './base64.js';
import { verifyBlob } from './publish.js';

/** Tree entries (writes + deletions) for the files generated from `doc`, on top of the tree `treeSha`. */
export async function generatedEntries(api, treeSha, doc, { verify = true } = {}) {
  const tree = await api.getTree(treeSha, true);
  const existing = new Map((tree.tree || []).filter((e) => e.type === 'blob').map((e) => [e.path, e.sha]));
  const readText = async (path) => {
    const sha = existing.get(path);
    if (!sha) return null;
    const b = await api.getBlob(sha);
    return new TextDecoder().decode(base64ToBytes((b.content || '').replace(/\s/g, '')));
  };
  const base = siteBase(doc, { owner: api.owner, repo: api.repo });
  const { write, remove } = await generatedFiles(doc, base, existing, readText);
  const entries = [];
  for (const f of write) {
    const bytes = textToBytes(f.text);
    if (existing.get(f.path) === await gitBlobSha(bytes)) continue; // unchanged
    const blob = await api.createBlob(bytesToBase64(bytes), 'base64');
    if (verify) await verifyBlob(api, blob.sha, bytes, f.path);
    entries.push({ path: f.path, mode: '100644', type: 'blob', sha: blob.sha });
  }
  for (const path of remove) entries.push({ path, mode: '100644', type: 'blob', sha: null });
  return entries;
}
