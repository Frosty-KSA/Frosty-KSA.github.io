// Copy the committed site code (HEAD of the current branch) into the TEST repo Frosty-KSA/portfolio-test, so real
// end-to-end tests can check the live pages, not only the data files. Never touches the real site repo.
// Content (data/, assets/) and the test repo's own files are left alone. One normal commit; unchanged files are reused.
// Usage: node tests/real/sync-code.mjs --run
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { GitHub } from '../../admin/js/github-api.js';

if (!process.argv.includes('--run')) { console.log('Code sync skipped (pass --run to start it).'); process.exit(0); }
const OWNER = 'Frosty-KSA'; const REPO = 'portfolio-test'; const BRANCH = 'main';
if (REPO === 'Frosty-KSA.github.io') throw new Error('Refusing to sync into the real site repo.');
const token = readFileSync(new URL('../../.env', import.meta.url), 'utf8').match(/^PORTFOLIO_TEST_TOKEN=(\S+)/m)?.[1];
if (!token) { console.error('PORTFOLIO_TEST_TOKEN missing in .env'); process.exit(1); }
const api = new GitHub({ token, owner: OWNER, repo: REPO });

const root = new URL('../../', import.meta.url);
const SKIP = /^(data\/|assets\/|tests\/|references\/|CLAUDE\.md$|README\.md$|CNAME$|\.env|package(-lock)?\.json$)/;
const files = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).split('\n').filter((f) => f && !SKIP.test(f));
const gitSha = (buf) => createHash('sha1').update(`blob ${buf.length}\0`).update(buf).digest('hex');

const head = await api.getBranchHead(BRANCH);
const commit = await api.getCommit(head);
const remote = new Map((await api.getTree(commit.tree.sha, true)).tree.filter((e) => e.type === 'blob').map((e) => [e.path, e.sha]));
const entries = []; let uploaded = 0;
for (const f of files) {
  const buf = execFileSync('git', ['show', `HEAD:${f}`], { cwd: root, maxBuffer: 64 * 1024 * 1024 });
  const sha = gitSha(buf);
  if (remote.get(f) === sha) continue;
  const blob = await api.createBlob(buf.toString('base64'), 'base64');
  if (blob.sha !== sha) throw new Error(`Blob mismatch for ${f}`);
  entries.push({ path: f, mode: '100644', type: 'blob', sha }); uploaded++;
}
if (!entries.length) { console.log(`Test repo already has the current code (${files.length} files).`); process.exit(0); }
const rev = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const tree = await api.createTree(commit.tree.sha, entries);
const c = await api.createCommit(`Sync site code from dev ${rev} (test repo)`, tree.sha, [head]);
await api.updateBranch(BRANCH, c.sha);
console.log(`Synced ${uploaded} changed file(s) of ${files.length} to ${OWNER}/${REPO} as ${c.sha.slice(0, 7)}.`);
