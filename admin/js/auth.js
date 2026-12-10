// Token handling. The fine-grained token lives ONLY in this browser's localStorage; it is never committed.
import { GitHub, GitHubError } from './github-api.js';
import { bytesToBase64, textToBytes } from './base64.js';

const KEY = 'mh-admin-token';

export const getToken = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
export const setToken = (t) => localStorage.setItem(KEY, t.trim());
export const clearToken = () => localStorage.removeItem(KEY);

export function makeApi(cfg, token = getToken()) {
  return new GitHub({ token, owner: cfg.owner, repo: cfg.repo, apiBase: cfg.apiBase });
}

/**
 * Check what the token can do. Throws GitHubError (auth / notFound / permission) with a precise message.
 * Returns { repo, pages: 'ok' | 'missing-permission' | 'disabled' }.
 */
export async function verifyAccess(api, branch) {
  if (!api.token) throw new GitHubError('auth', 'No GitHub token. Paste your fine-grained token to log in.');
  const repo = await api.getRepo(); // 401 → expired/revoked, 404 → wrong repo or no access
  await api.getBranchHead(branch);  // branch exists and Contents can be read
  // Contents: write — creating an unreferenced blob changes nothing on the site and proves write access.
  try {
    await api.createBlob(bytesToBase64(textToBytes('admin access check\n')), 'base64');
  } catch (e) {
    if (e.kind === 'permission' || e.kind === 'notFound') {
      throw new GitHubError('permission', 'This token can read the repository but cannot write to it. Give it "Contents: Read and write" permission.', { status: e.status });
    }
    throw e;
  }
  let pages = 'ok';
  try {
    const info = await api.getPagesInfo();
    if (info === null) pages = 'disabled';
  } catch (e) {
    if (e.kind === 'permission') pages = 'missing-permission'; else throw e;
  }
  return { repo, pages };
}
