// REAL end-to-end test against the owner's separate test repository Frosty-KSA/portfolio-test (never the real site).
// Token: PORTFOLIO_TEST_TOKEN in the git-ignored .env file. The token is never printed.
// Usage: node tests/real/portfolio-test.mjs --run   (without --run it does nothing, so test runners never start it by accident)
import { readFileSync } from 'node:fs';
import { GitHub, GitHubError } from '../../admin/js/github-api.js';
import { verifyAccess } from '../../admin/js/auth.js';
import { publish, ConflictError } from '../../admin/js/publish.js';
import { loadRepoState } from '../../admin/js/repo.js';
import { restoreVersion, listContentHistory } from '../../admin/js/restore.js';
import { watchDeploy } from '../../admin/js/deploy-status.js';
import { bytesToBase64, textToBytes } from '../../admin/js/base64.js';
import { stripImageMetadata } from '../../admin/js/media-tools.js';
import { stlToBinary } from '../../js/shared/stl.js';
import { makePng, makeWingStlAscii, makePdf } from '../fixtures.mjs';

if (!process.argv.includes('--run')) { console.log('Real GitHub test skipped (pass --run to start it).'); process.exit(0); }
const OWNER = 'Frosty-KSA'; const REPO = 'portfolio-test'; const BRANCH = 'main';
const PAGES = 'https://frosty-ksa.github.io/portfolio-test';
const env = readFileSync(new URL('../../.env', import.meta.url), 'utf8');
const token = env.match(/^PORTFOLIO_TEST_TOKEN=(\S+)/m)?.[1];
if (!token) { console.error('PORTFOLIO_TEST_TOKEN missing in .env'); process.exit(1); }
const api = new GitHub({ token, owner: OWNER, repo: REPO });

const results = [];
const check = (name, ok, extra = '') => { const line = `${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? ' — ' + extra : ''}`; results.push(line); console.log(line); };
const step = (s) => console.log(`\n== ${s}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const seed = JSON.parse(readFileSync(new URL('../../data/content.json', import.meta.url), 'utf8'));
const fileAt = async (path, ref) => {
  const commit = await api.getCommit(ref || await api.getBranchHead(BRANCH));
  const tree = await api.getTree(commit.tree.sha, true);
  const e = tree.tree.find((x) => x.path === path);
  if (!e) return null;
  const b = await api.getBlob(e.sha);
  return Buffer.from(b.content, 'base64');
};
const historyLength = async () => { let n = 0; let s = await api.getBranchHead(BRANCH); while (s && n < 200) { n++; s = (await api.getCommit(s)).parents[0]?.sha; } return n; };
async function deployed(commitSha, label, { since, publishId } = {}) {
  const t0 = Date.now(); const seen = [];
  const checkLive = publishId ? async () => JSON.parse((await pagesFetch('data/version.json', 1)) || '{}').publishId === publishId : null;
  const final = await watchDeploy(api, commitSha, { since, checkLive, interval: 6000, timeout: 9 * 60 * 1000, onUpdate: (u) => { if (seen.at(-1) !== u.state) { seen.push(u.state); console.log(`   deploy: ${u.state} ${u.message || ''}`); } } });
  check(`${label}: GitHub Pages build finished`, final === 'built', `${seen.join(' → ')} in ${Math.round((Date.now() - t0) / 1000)} s`);
  return final;
}
async function pagesFetch(path, tries = 20) {
  for (let i = 0; i < tries; i++) {
    const r = await fetch(`${PAGES}/${path}${path.includes('?') ? '&' : '?'}t=${Date.now()}`, { cache: 'no-store' }).catch(() => null);
    if (r?.ok) return Buffer.from(await r.arrayBuffer());
    await sleep(5000);
  }
  return null;
}

try {
  step('1. Token and access');
  const access = await verifyAccess(api, BRANCH);
  check('token can read, write and see Pages status', access.pages === 'ok', `pages: ${access.pages}`);
  const bad = new GitHub({ token: 'github_pat_invalid', owner: OWNER, repo: REPO });
  await bad.getRepo().then(() => check('invalid token rejected', false), (e) => check('invalid token rejected with an "auth" error', e.kind === 'auth', e.message));
  const other = new GitHub({ token, owner: OWNER, repo: 'Frosty-KSA.github.io' });
  await other.createBlob('eA==', 'base64').then(() => check('token is limited to the test repo', false, 'could write to the real repo!'),
    (e) => check('token cannot write to the real site repo (scoped to portfolio-test)', ['notFound', 'permission'].includes(e.kind), e.kind));

  step('2. First publish: content + binary files (Base64, verified by read-back)');
  const head0 = await api.getBranchHead(BRANCH);
  const n0 = await historyLength();
  const png = stripImageMetadata(makePng(640, 360, { seed: 4, text: 'GPS 21.5N 39.2E' })).bytes;
  const pdf = new Uint8Array(makePdf('portfolio-test document'));
  const allBytes = Uint8Array.from({ length: 4096 }, (_, i) => (i * 37) & 255);
  const doc1 = structuredClone(seed);
  doc1.settings.tagline = { en: `E2E run ${new Date().toISOString()}` };
  doc1.assets['assets/img/e2e-cover.png'] = { alt: { en: 'Test image' }, kind: 'image', width: 640, height: 360 };
  const files1 = [{ path: 'assets/img/e2e-cover.png', bytes: png }, { path: 'assets/docs/e2e.pdf', bytes: pdf }, { path: 'assets/data/e2e-allbytes.bin', bytes: allBytes }];
  const r1 = await publish({ api, branch: BRANCH, baseSha: head0, doc: doc1, files: files1, message: 'E2E test: first publish', onProgress: (p) => p.stage !== 'upload' && console.log(`   ${p.stage}`) });
  check('publish created exactly one commit', (await historyLength()) === n0 + 1 && (await api.getBranchHead(BRANCH)) === r1.commitSha);
  check('existing README.md kept', !!(await fileAt('README.md')));
  for (const f of files1) check(`${f.path} on GitHub is byte-identical`, Buffer.from(f.bytes).equals(await fileAt(f.path)));
  check('uploaded PNG contains no location text', (await fileAt('assets/img/e2e-cover.png')).indexOf('GPS') === -1);
  await deployed(r1.commitSha, 'first publish', { since: r1.doc.updatedAt, publishId: r1.publishId });
  const v1 = JSON.parse((await pagesFetch('data/version.json')) || '{}');
  check('live test site serves the new version.json', v1.publishId === r1.publishId, `${v1.publishId} vs ${r1.publishId}`);
  const livePng = await pagesFetch('assets/img/e2e-cover.png');
  check('live test site serves the PNG byte-for-byte', !!livePng && Buffer.from(png).equals(livePng));
  const liveBin = await pagesFetch('assets/data/e2e-allbytes.bin');
  check('live test site serves all 256 byte values unchanged', !!liveBin && Buffer.from(allBytes).equals(liveBin));

  step('3. Second publish: edit, add STL (ASCII→binary), delete a file');
  let s = await loadRepoState(api, BRANCH);
  check('admin loads the published content back', s.doc.settings.tagline.en === doc1.settings.tagline.en && s.assets.has('assets/docs/e2e.pdf'));
  const ascii = Buffer.from(makeWingStlAscii());
  const stl = new Uint8Array(stlToBinary(ascii.buffer.slice(ascii.byteOffset, ascii.byteOffset + ascii.length)));
  const doc2 = structuredClone(s.doc); doc2.settings.tagline = { en: 'E2E second version' };
  const r2 = await publish({ api, branch: BRANCH, baseSha: s.headSha, doc: doc2, files: [{ path: 'assets/models/e2e-wing.stl', bytes: stl }], deletePaths: ['assets/docs/e2e.pdf'], message: 'E2E test: second publish' });
  check('STL stored byte-identical', Buffer.from(stl).equals(await fileAt('assets/models/e2e-wing.stl')));
  check('deleted file is gone, other files stay', !(await fileAt('assets/docs/e2e.pdf')) && !!(await fileAt('assets/img/e2e-cover.png')) && !!(await fileAt('README.md')));

  step('4. Conflict: someone else changes the branch');
  s = await loadRepoState(api, BRANCH);
  const ext = await api.createBlob(bytesToBase64(textToBytes(`other device ${Date.now()}\n`)), 'base64');
  const headC = await api.getCommit(s.headSha);
  const extTree = await api.createTree(headC.tree.sha, [{ path: 'notes-from-other-device.txt', mode: '100644', type: 'blob', sha: ext.sha }]);
  const extCommit = await api.createCommit('E2E test: edit from another device', extTree.sha, [s.headSha]);
  await api.updateBranch(BRANCH, extCommit.sha);
  const doc3 = structuredClone(s.doc); doc3.settings.tagline = { en: 'should not be published' };
  await publish({ api, branch: BRANCH, baseSha: s.headSha, doc: doc3 }).then(
    () => check('stale publish refused', false, 'it was published!'),
    (e) => check('stale publish refused with a conflict', e instanceof ConflictError));
  check('branch still has the other device\'s commit (nothing overwritten)', (await api.getBranchHead(BRANCH)) === extCommit.sha);
  await api.updateBranch(BRANCH, r1.commitSha).then(() => check('non-fast-forward (rewind) refused by GitHub', false), (e) => check('GitHub refuses rewinding the branch without force', e instanceof GitHubError && e.kind === 'conflict', e.message));

  step('5. History and restore of the first publish');
  const hist = await listContentHistory(api, BRANCH);
  check('history lists both publishes, newest first', hist[0]?.sha === r2.commitSha && hist[1]?.sha === r1.commitSha, hist.slice(0, 3).map((h) => h.message.split('\n')[0]).join(' | '));
  s = await loadRepoState(api, BRANCH);
  const nBefore = await historyLength();
  const rr = await restoreVersion({ api, branch: BRANCH, baseSha: s.headSha, targetSha: r1.commitSha, message: 'E2E test: restore first publish' });
  const after = await loadRepoState(api, BRANCH);
  check('restore made one new commit (no history rewritten)', (await historyLength()) === nBefore + 1 && after.headSha === rr.commitSha);
  check('content is back to the first version', after.doc.settings.tagline.en === doc1.settings.tagline.en);
  check('deleted PDF is back, byte-identical', Buffer.from(pdf).equals(await fileAt('assets/docs/e2e.pdf')));
  check('STL added later is removed', !(await fileAt('assets/models/e2e-wing.stl')));
  check('non-content files untouched (README, other device\'s note)', !!(await fileAt('README.md')) && !!(await fileAt('notes-from-other-device.txt')));
  await deployed(rr.commitSha, 'restore', { since: rr.publishedAt, publishId: rr.publishId });
  const vr = JSON.parse((await pagesFetch('data/version.json')) || '{}');
  check('live test site serves the restored version', vr.publishId?.startsWith('restore-'), vr.publishId);
  const liveContent = JSON.parse((await pagesFetch('data/content.json')) || '{}');
  check('live content.json shows the restored text', liveContent.settings?.tagline?.en === doc1.settings.tagline.en);
} catch (e) {
  check('unexpected error', false, `${e.name}: ${e.message}`);
}
const fails = results.filter((l) => l.startsWith('FAIL')).length;
console.log(`\n${results.length - fails} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
