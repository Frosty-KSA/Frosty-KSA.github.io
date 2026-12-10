// Local mock of the parts of the GitHub REST API the admin panel uses. No network calls leave this machine.
// Git objects are stored in memory with real git blob SHAs, so byte-for-byte checks behave like GitHub.
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';

const sha1 = (data) => createHash('sha1').update(data).digest('hex');
const blobSha = (buf) => sha1(Buffer.concat([Buffer.from(`blob ${buf.length}\0`), buf]));

export async function createMockGitHub({ port = 0, owner = 'test-owner', repo = 'test-repo', branch = 'main', files = {}, token = 'good-token', readOnlyToken = 'ro-token' } = {}) {
  const blobs = new Map(); const trees = new Map(); const commits = new Map(); const refs = new Map();
  const builds = []; const calls = []; const faults = [];
  const opts = { pagesEnabled: true, pagesForbidden: false, buildPollsUntilDone: 1, buildFails: false };
  let clock = Date.parse('2026-01-01T00:00:00Z');

  const putBlob = (buf) => { const s = blobSha(buf); blobs.set(s, buf); return s; };
  const putTree = (map) => {
    const s = sha1('tree\0' + [...map.entries()].sort().map(([p, e]) => `${e.mode} ${p} ${e.sha}`).join('\n'));
    trees.set(s, map); return s;
  };
  const putCommit = (tree, parents, message) => {
    clock += 60_000;
    const c = { tree, parents, message, date: new Date(clock).toISOString() };
    const s = sha1(`commit\0${tree}\0${parents.join(',')}\0${message}\0${clock}`);
    commits.set(s, c); return s;
  };
  // initial commit
  const init = new Map();
  for (const [p, content] of Object.entries(files)) {
    const buf = Buffer.isBuffer(content) ? content : Buffer.from(content);
    init.set(p, { mode: '100644', type: 'blob', sha: putBlob(buf), size: buf.length });
  }
  refs.set(branch, putCommit(putTree(init), [], 'Initial commit'));

  const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept, X-GitHub-Api-Version', 'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS' };
  const send = (res, status, body) => { res.writeHead(status, { 'Content-Type': 'application/json', ...CORS }); res.end(body === undefined ? '' : JSON.stringify(body)); };
  const err = (res, status, message) => send(res, status, { message });

  const server = createServer(async (req, res) => {
    if (req.method === 'OPTIONS') { res.writeHead(204, CORS); res.end(); return; }
    const url = new URL(req.url, 'http://x');
    let body = '';
    for await (const c of req) body += c;
    const json = body ? JSON.parse(body) : null;
    calls.push({ method: req.method, path: url.pathname + url.search, body: json });

    const fault = faults.findIndex((f) => f.method === req.method && f.match.test(url.pathname));
    if (fault >= 0) {
      const f = faults.splice(fault, 1)[0];
      if (f.status === 'network') { req.socket.destroy(); return; }
      if (f.status === 'moveBranch') { const s = putCommit(commits.get(refs.get(branch)).tree, [refs.get(branch)], 'Edit from another device'); refs.set(branch, s); }
      else return err(res, f.status, f.message || 'Injected failure');
    }

    const auth = req.headers.authorization?.replace(/^Bearer /, '');
    if (auth !== token && auth !== readOnlyToken) return err(res, 401, 'Bad credentials');
    const isWrite = req.method !== 'GET';
    if (isWrite && auth === readOnlyToken) return err(res, 403, 'Resource not accessible by personal access token');

    const base = `/repos/${owner}/${repo}`;
    if (!url.pathname.startsWith(base)) return err(res, 404, 'Not Found');
    const p = url.pathname.slice(base.length);
    let m;

    if (p === '' && req.method === 'GET') {
      const size = [...blobs.values()].reduce((a, b) => a + b.length, 0);
      return send(res, 200, { full_name: `${owner}/${repo}`, size: Math.ceil(size / 1024), private: false, default_branch: branch, permissions: { admin: true, push: true, pull: true } });
    }
    if ((m = p.match(/^\/git\/ref\/heads\/(.+)$/)) && req.method === 'GET') {
      const s = refs.get(decodeURIComponent(m[1]));
      return s ? send(res, 200, { ref: `refs/heads/${m[1]}`, object: { sha: s, type: 'commit' } }) : err(res, 404, 'Not Found');
    }
    if ((m = p.match(/^\/git\/refs\/heads\/(.+)$/)) && req.method === 'PATCH') {
      const b = decodeURIComponent(m[1]); const cur = refs.get(b); const next = commits.get(json.sha);
      if (!next) return err(res, 422, 'Object does not exist');
      if (!json.force && !next.parents.includes(cur)) return err(res, 422, 'Update is not a fast forward');
      refs.set(b, json.sha);
      // opts.mislabelBuilds reproduces real GitHub: the build record can carry the PREVIOUS commit's sha.
      builds.push({ commit: opts.mislabelBuilds ? cur : json.sha, polls: 0, status: 'building', created_at: new Date().toISOString() });
      return send(res, 200, { ref: `refs/heads/${b}`, object: { sha: json.sha } });
    }
    if ((m = p.match(/^\/git\/commits\/([0-9a-f]{40})$/)) && req.method === 'GET') {
      const c = commits.get(m[1]);
      return c ? send(res, 200, { sha: m[1], tree: { sha: c.tree }, parents: c.parents.map((s) => ({ sha: s })), message: c.message }) : err(res, 404, 'Not Found');
    }
    if ((m = p.match(/^\/git\/trees\/([0-9a-f]{40})$/)) && req.method === 'GET') {
      const t = trees.get(m[1]);
      if (!t) return err(res, 404, 'Not Found');
      return send(res, 200, { sha: m[1], truncated: false, tree: [...t.entries()].map(([path, e]) => ({ path, ...e })) });
    }
    if ((m = p.match(/^\/git\/blobs\/([0-9a-f]{40})$/)) && req.method === 'GET') {
      const b = blobs.get(m[1]);
      if (!b) return err(res, 404, 'Not Found');
      const b64 = b.toString('base64').replace(/(.{60})/g, '$1\n'); // GitHub wraps base64 lines
      return send(res, 200, { sha: m[1], size: b.length, encoding: 'base64', content: b64 });
    }
    if (p === '/git/blobs' && req.method === 'POST') {
      const buf = json.encoding === 'base64' ? Buffer.from(json.content, 'base64') : Buffer.from(json.content, 'utf8');
      if (opts.corruptNextBlob && buf.length) { opts.corruptNextBlob = false; buf[0] ^= 0xff; } // simulate a damaged upload
      return send(res, 201, { sha: putBlob(buf) });
    }
    if (p === '/git/trees' && req.method === 'POST') {
      const baseMap = json.base_tree ? trees.get(json.base_tree) : new Map();
      if (!baseMap) return err(res, 422, 'base_tree is not a valid tree');
      const map = new Map(baseMap);
      for (const e of json.tree) {
        if (e.sha === null) {
          if (!map.has(e.path)) return err(res, 422, `GitRPC::BadObjectState: path ${e.path} does not exist`);
          map.delete(e.path);
        } else {
          const b = blobs.get(e.sha);
          if (!b) return err(res, 422, `tree.sha ${e.sha} is not a valid blob`);
          map.set(e.path, { mode: e.mode, type: 'blob', sha: e.sha, size: b.length });
        }
      }
      return send(res, 201, { sha: putTree(map) });
    }
    if (p === '/git/commits' && req.method === 'POST') {
      if (!trees.has(json.tree)) return err(res, 422, 'Tree does not exist');
      return send(res, 201, { sha: putCommit(json.tree, json.parents || [], json.message) });
    }
    if (p === '/commits' && req.method === 'GET') {
      const path = url.searchParams.get('path'); const per = Number(url.searchParams.get('per_page') || 30);
      let s = refs.get(url.searchParams.get('sha') || branch); const out = [];
      while (s && out.length < per) {
        const c = commits.get(s); const parent = c.parents[0];
        const here = trees.get(c.tree).get(path)?.sha; const before = parent ? trees.get(commits.get(parent).tree).get(path)?.sha : undefined;
        if (!path || here !== before) out.push({ sha: s, html_url: `https://github.com/${owner}/${repo}/commit/${s}`, commit: { message: c.message, author: { name: 'Owner', date: c.date }, committer: { date: c.date } } });
        s = parent;
      }
      return send(res, 200, out);
    }
    if (p === '/pages' && req.method === 'GET') {
      if (opts.pagesForbidden) return err(res, 403, 'Resource not accessible by personal access token');
      return opts.pagesEnabled ? send(res, 200, { status: 'built', html_url: `https://${owner}.github.io/` }) : err(res, 404, 'Not Found');
    }
    if (p === '/pages/builds/latest' && req.method === 'GET') {
      if (opts.pagesForbidden) return err(res, 403, 'Resource not accessible by personal access token');
      if (!opts.pagesEnabled) return err(res, 404, 'Not Found');
      const b = builds[builds.length - 1];
      if (!b) return send(res, 200, { status: 'built', commit: refs.get(branch) });
      b.polls++;
      if (b.polls > opts.buildPollsUntilDone) b.status = opts.buildFails ? 'errored' : 'built';
      return send(res, 200, { status: b.status, commit: b.commit, created_at: b.created_at, error: { message: b.status === 'errored' ? 'Page build failed.' : null } });
    }
    return err(res, 404, `Mock: no route for ${req.method} ${p}`);
  });

  await new Promise((r) => server.listen(port, '127.0.0.1', r));
  port = server.address().port;
  const fileAt = (path, ref = branch) => {
    const sha = refs.get(ref) || ref; const t = trees.get(commits.get(sha).tree);
    const e = t.get(path); return e ? blobs.get(e.sha) : null;
  };
  return {
    url: `http://127.0.0.1:${port}`, owner, repo, branch, token, readOnlyToken, opts, calls,
    close: () => new Promise((r) => server.close(r)),
    head: () => refs.get(branch),
    commitCount: () => { let n = 0; let s = refs.get(branch); while (s) { n++; s = commits.get(s).parents[0]; } return n; },
    fileAt,
    pathsAt: (ref = branch) => [...trees.get(commits.get(refs.get(ref) || ref).tree).keys()].sort(),
    /** Make the next matching request fail: status number, 'network' (dropped connection) or 'moveBranch'. */
    failNext: (method, match, status, message) => faults.push({ method, match, status, message }),
    /** Simulate an edit made elsewhere (e.g. another device): adds a commit on the branch. */
    externalCommit(path, content, message = 'Edit from another device') {
      const cur = refs.get(branch); const map = new Map(trees.get(commits.get(cur).tree));
      const buf = Buffer.from(content); map.set(path, { mode: '100644', type: 'blob', sha: putBlob(buf), size: buf.length });
      refs.set(branch, putCommit(putTree(map), [cur], message));
    },
  };
}
