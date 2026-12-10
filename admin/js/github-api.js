// Minimal GitHub REST client for the admin panel (Git Data API, commits, Pages builds).
// Every failure becomes a GitHubError with a `kind` the UI turns into a clear message.

export const TOKEN_HELP_URL = 'https://github.com/Frosty-KSA/Frosty-KSA.github.io#creating-a-github-token';

export class GitHubError extends Error {
  constructor(kind, message, { status = 0, details = null } = {}) {
    super(message);
    this.name = 'GitHubError';
    this.kind = kind; // network | auth | permission | notFound | conflict | rateLimit | validation | server | tooLarge
    this.status = status;
    this.details = details;
  }
}

const MESSAGES = {
  network: 'Could not reach GitHub. Check your internet connection and try again.',
  auth: 'Your GitHub token is missing, expired or revoked. Create a new token and log in again.',
  permission: 'Your token does not have the permissions this needs (Contents: Read and write, Pages: Read) for this repository.',
  notFound: 'GitHub could not find this repository, branch or file. Check the repository name, and that the token has access to it.',
  rateLimit: 'GitHub rate limit reached. Wait a few minutes and try again.',
  conflict: 'The branch changed on GitHub while publishing.',
  server: 'GitHub had a temporary problem. Try again in a moment.',
  tooLarge: 'This file is too large for GitHub (100 MB limit). Compress it and try again.',
};

export class GitHub {
  /** @param {{token:string, owner:string, repo:string, apiBase?:string, fetchImpl?:Function}} o */
  constructor({ token, owner, repo, apiBase = 'https://api.github.com', fetchImpl }) {
    this.token = token; this.owner = owner; this.repo = repo;
    this.apiBase = apiBase.replace(/\/$/, '');
    this.fetch = fetchImpl || globalThis.fetch.bind(globalThis);
  }

  get repoPath() { return `/repos/${encodeURIComponent(this.owner)}/${encodeURIComponent(this.repo)}`; }

  async request(method, path, body, { allow404 = false } = {}) {
    const url = path.startsWith('http') ? path : `${this.apiBase}${path}`;
    let res;
    try {
      res = await this.fetch(url, {
        method,
        headers: {
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
          ...(body ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body ? JSON.stringify(body) : undefined,
        cache: 'no-store',
      });
    } catch (e) {
      throw new GitHubError('network', MESSAGES.network, { details: e.message });
    }
    if (res.ok) return res.status === 204 ? null : res.json();
    if (res.status === 404 && allow404) return null;
    let data = null;
    try { data = await res.json(); } catch { /* not JSON */ }
    const msg = data?.message || res.statusText;
    if (res.status === 401) throw new GitHubError('auth', MESSAGES.auth, { status: 401, details: msg });
    if (res.status === 403 || res.status === 429) {
      if (res.headers.get('x-ratelimit-remaining') === '0' || /rate limit/i.test(msg)) throw new GitHubError('rateLimit', MESSAGES.rateLimit, { status: res.status, details: msg });
      throw new GitHubError('permission', MESSAGES.permission, { status: 403, details: msg });
    }
    if (res.status === 404) throw new GitHubError('notFound', MESSAGES.notFound, { status: 404, details: msg });
    if (res.status === 409) throw new GitHubError('conflict', MESSAGES.conflict, { status: 409, details: msg });
    if (res.status === 413) throw new GitHubError('tooLarge', MESSAGES.tooLarge, { status: 413, details: msg });
    if (res.status === 422) {
      if (/fast forward|Update is not a fast forward|Reference cannot be updated/i.test(msg)) throw new GitHubError('conflict', MESSAGES.conflict, { status: 422, details: msg });
      throw new GitHubError('validation', `GitHub rejected the request: ${msg}`, { status: 422, details: data });
    }
    throw new GitHubError('server', MESSAGES.server, { status: res.status, details: msg });
  }

  // ---- repository & refs ----
  getRepo() { return this.request('GET', this.repoPath); }
  async getBranchHead(branch) {
    const ref = await this.request('GET', `${this.repoPath}/git/ref/heads/${encodeURIComponent(branch)}`);
    return ref.object.sha;
  }
  updateBranch(branch, sha) {
    return this.request('PATCH', `${this.repoPath}/git/refs/heads/${encodeURIComponent(branch)}`, { sha, force: false });
  }

  // ---- git objects ----
  getCommit(sha) { return this.request('GET', `${this.repoPath}/git/commits/${sha}`); }
  getTree(sha, recursive = false) { return this.request('GET', `${this.repoPath}/git/trees/${sha}${recursive ? '?recursive=1' : ''}`); }
  getBlob(sha) { return this.request('GET', `${this.repoPath}/git/blobs/${sha}`); }
  createBlob(content, encoding = 'base64') { return this.request('POST', `${this.repoPath}/git/blobs`, { content, encoding }); }
  createTree(baseTree, tree) { return this.request('POST', `${this.repoPath}/git/trees`, { base_tree: baseTree, tree }); }
  createCommit(message, tree, parents) { return this.request('POST', `${this.repoPath}/git/commits`, { message, tree, parents }); }

  // ---- history & pages ----
  listCommits({ branch, path, perPage = 30, page = 1 }) {
    const q = new URLSearchParams({ sha: branch, per_page: String(perPage), page: String(page) });
    if (path) q.set('path', path);
    return this.request('GET', `${this.repoPath}/commits?${q}`);
  }
  getPagesInfo() { return this.request('GET', `${this.repoPath}/pages`, null, { allow404: true }); }
  getLatestPagesBuild() { return this.request('GET', `${this.repoPath}/pages/builds/latest`, null, { allow404: true }); }
}

/** Human-readable message for any error thrown by the admin. */
export function describeError(e) {
  if (e instanceof GitHubError) return e.message + (e.details && typeof e.details === 'string' ? ` (GitHub said: ${e.details})` : '');
  return e?.message || String(e);
}
