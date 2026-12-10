// Version history, non-destructive restore and deploy status against the local mock GitHub API.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMockGitHub } from '../mock-github/server.mjs';
import { GitHub } from '../../admin/js/github-api.js';
import { publish, ConflictError } from '../../admin/js/publish.js';
import { loadRepoState } from '../../admin/js/repo.js';
import { restoreVersion, listContentHistory } from '../../admin/js/restore.js';
import { watchDeploy } from '../../admin/js/deploy-status.js';
import { makePng } from '../fixtures.mjs';

const seed = readFileSync(new URL('../../data/content.json', import.meta.url), 'utf8');
let gh;
after(() => gh?.close());
async function repo() {
  gh?.close();
  gh = await createMockGitHub({ files: { CNAME: 'example.com\n', 'js/app.js': 'v1 code', 'data/content.json': seed, 'data/version.json': '{}' } });
  return new GitHub({ token: gh.token, owner: gh.owner, repo: gh.repo, apiBase: gh.url });
}
async function edit(api, fn, files = [], deletePaths = []) {
  const s = await loadRepoState(api, 'main');
  const doc = structuredClone(s.doc); fn(doc);
  return publish({ api, branch: 'main', baseSha: s.headSha, doc, files, deletePaths });
}

test('restore brings back old content + files as a NEW commit and never touches code', async () => {
  const api = await repo();
  const img1 = Buffer.from(makePng(30, 30, { seed: 1 }));
  const v1 = await edit(api, (d) => { d.settings.tagline = { en: 'version 1' }; }, [{ path: 'assets/img/one.png', bytes: new Uint8Array(img1) }]);
  await edit(api, (d) => { d.settings.tagline = { en: 'version 2' }; }, [{ path: 'assets/img/two.png', bytes: new Uint8Array(makePng(20, 20)) }], ['assets/img/one.png']);
  gh.externalCommit('js/app.js', 'v2 code (newer design)', 'Code change');
  const s = await loadRepoState(api, 'main');
  const before = gh.commitCount(); const oldHead = gh.head();

  const r = await restoreVersion({ api, branch: 'main', baseSha: s.headSha, targetSha: v1.commitSha });
  assert.equal(gh.commitCount(), before + 1, 'one new commit, history kept');
  assert.equal(gh.head(), r.commitSha);
  assert.equal(JSON.parse(gh.fileAt('data/content.json')).settings.tagline.en, 'version 1');
  assert.ok(gh.fileAt('assets/img/one.png').equals(img1), 'deleted file is back, identical');
  assert.equal(gh.fileAt('assets/img/two.png'), null, 'file added later is removed');
  assert.equal(gh.fileAt('js/app.js').toString(), 'v2 code (newer design)', 'site code NOT rolled back');
  assert.equal(gh.fileAt('CNAME').toString(), 'example.com\n');
  assert.equal(JSON.parse(gh.fileAt('data/content.json', oldHead)).settings.tagline.en, 'version 2', 'older commits still exist unchanged');
  assert.equal(gh.calls.filter((c) => c.method === 'PATCH' && c.body?.force).length, 0, 'never force-pushed');
  assert.notEqual(JSON.parse(gh.fileAt('data/version.json')).publishId, undefined);
});

test('restore refuses when the branch changed since loading', async () => {
  const api = await repo();
  const v1 = await edit(api, (d) => { d.settings.tagline = { en: 'v1' }; });
  const s = await loadRepoState(api, 'main');
  gh.externalCommit('data/content.json', seed);
  await assert.rejects(restoreVersion({ api, branch: 'main', baseSha: s.headSha, targetSha: v1.commitSha }), ConflictError);
});

test('history lists only commits that changed content.json, newest first', async () => {
  const api = await repo();
  await edit(api, (d) => { d.settings.tagline = { en: 'a' }; });
  gh.externalCommit('js/app.js', 'code only', 'Code only change');
  await edit(api, (d) => { d.settings.tagline = { en: 'b' }; });
  const h = await listContentHistory(api, 'main');
  assert.deepEqual(h.map((x) => x.message), ['Update content from admin panel', 'Update content from admin panel', 'Initial commit']);
  assert.ok(h[0].date >= h[1].date);
});

test('deploy status: building → built, errored, and missing Pages permission', async () => {
  const api = await repo();
  const r = await edit(api, (d) => { d.settings.tagline = { en: 'deploy' }; });
  const states = [];
  const final = await watchDeploy(api, r.commitSha, { onUpdate: (u) => states.push(u.state), sleep: async () => {} });
  assert.equal(final, 'built');
  assert.deepEqual(states, ['building', 'built']);
  gh.opts.buildFails = true;
  const r2 = await edit(api, (d) => { d.settings.tagline = { en: 'deploy 2' }; });
  assert.equal(await watchDeploy(api, r2.commitSha, { sleep: async () => {} }), 'errored');
  gh.opts.pagesForbidden = true;
  assert.equal(await watchDeploy(api, r2.commitSha, { sleep: async () => {} }), 'unavailable');
});

test('deploy status copes with GitHub labelling the build with the previous commit (seen on the real test repo)', async () => {
  const api = await repo();
  gh.opts.mislabelBuilds = true;
  const r = await edit(api, (d) => { d.settings.tagline = { en: 'mislabelled' }; });
  // old behaviour (no publish time): the build is never recognised → times out
  assert.equal(await watchDeploy(api, r.commitSha, { sleep: async () => {}, timeout: -1 }), 'timeout');
  // with the publish time, the build GitHub started after publishing counts as ours
  const states = [];
  assert.equal(await watchDeploy(api, r.commitSha, { since: r.doc.updatedAt, sleep: async () => {}, onUpdate: (u) => states.push(u.state) }), 'built');
  assert.equal(states.at(-1), 'built');
  // a build created BEFORE the publish is not mistaken for ours
  assert.equal(await watchDeploy(api, r.commitSha, { since: Date.now() + 60_000, sleep: async () => {}, timeout: -1 }), 'timeout');
});

test('deploy status: a mislabelled "built" waits for the live site when it can be checked', async () => {
  const api = await repo();
  gh.opts.mislabelBuilds = true;
  const r = await edit(api, (d) => { d.settings.tagline = { en: 'live check' }; });
  let liveCalls = 0;
  const checkLive = async () => ++liveCalls >= 4; // live site serves the new version on the 4th look
  const states = [];
  assert.equal(await watchDeploy(api, r.commitSha, { since: r.doc.updatedAt, checkLive, sleep: async () => {}, onUpdate: (u) => states.push(u.state) }), 'built');
  assert.equal(liveCalls, 4);
  assert.ok(states.includes('building') && states.at(-1) === 'built', states.join(','));
  // live check alone is enough even without Pages permission
  gh.opts.pagesForbidden = true;
  let n = 0;
  assert.equal(await watchDeploy(api, r.commitSha, { checkLive: async () => ++n >= 2, sleep: async () => {} }), 'built');
});

test('restore returns its publishId for the live check', async () => {
  const api = await repo();
  const v1 = await edit(api, (d) => { d.settings.tagline = { en: 'v1' }; });
  await edit(api, (d) => { d.settings.tagline = { en: 'v2' }; });
  const s = await loadRepoState(api, 'main');
  const rr = await restoreVersion({ api, branch: 'main', baseSha: s.headSha, targetSha: v1.commitSha });
  assert.equal(JSON.parse(gh.fileAt('data/version.json')).publishId, rr.publishId);
  assert.match(rr.publishedAt, /^\d{4}-/);
});
