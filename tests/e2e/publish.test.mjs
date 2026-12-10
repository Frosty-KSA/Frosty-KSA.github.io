// Admin publishing logic against the local mock GitHub API (no real network).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMockGitHub } from '../mock-github/server.mjs';
import { GitHub, GitHubError } from '../../admin/js/github-api.js';
import { publish, ConflictError, ValidationError, VerifyError } from '../../admin/js/publish.js';
import { loadRepoState } from '../../admin/js/repo.js';
import { bytesToBase64, base64ToBytes, gitBlobSha } from '../../admin/js/base64.js';
import { makePng, makeWingStlAscii, makePdf } from '../fixtures.mjs';

const seed = readFileSync(new URL('../../data/content.json', import.meta.url), 'utf8');
const randomBytes = (n) => { const b = new Uint8Array(n); for (let i = 0; i < n; i++) b[i] = (i * 7919 + (i >> 3) * 31) & 255; return b; };
const allBytes = () => Uint8Array.from({ length: 512 }, (_, i) => i & 255);

let gh;
async function freshRepo() {
  gh?.close();
  gh = await createMockGitHub({ files: { CNAME: 'example.com\n', 'index.html': '<!doctype html>', 'data/content.json': seed, 'data/version.json': '{}', 'assets/img/.gitkeep': '' } });
  return new GitHub({ token: gh.token, owner: gh.owner, repo: gh.repo, apiBase: gh.url });
}
after(() => gh?.close());

test('Base64 round-trip is byte-for-byte for every byte value and awkward sizes', async () => {
  for (const n of [0, 1, 2, 3, 4, 255, 256, 0x8000 - 1, 0x8000, 0x8000 + 1, 200_003]) {
    const b = randomBytes(n);
    assert.deepEqual(base64ToBytes(bytesToBase64(b)), b, `size ${n}`);
  }
  assert.deepEqual(base64ToBytes(bytesToBase64(allBytes())), allBytes());
  assert.deepEqual(base64ToBytes('AAEC\nAwQF\n'), Uint8Array.from([0, 1, 2, 3, 4, 5]), 'GitHub line-wrapped base64');
  assert.equal(await gitBlobSha(new TextEncoder().encode('hello\n')), 'ce013625030ba8dba906f756967f9e9ca394464a', 'matches `git hash-object`');
});

test('loadRepoState reads content.json and lists uploaded files', async () => {
  const api = await freshRepo();
  const s = await loadRepoState(api, 'main');
  assert.equal(s.headSha, gh.head());
  assert.equal(s.doc.settings.name.en, 'Mohammed Hashem');
  assert.equal(s.assets.size, 0, '.gitkeep is not listed as a file');
});

test('publish = exactly one commit, keeps root files (CNAME), binaries identical after read-back', async () => {
  const api = await freshRepo();
  const s = await loadRepoState(api, 'main');
  const doc = structuredClone(s.doc);
  doc.settings.tagline = { en: 'Edited tagline' };
  const png = new Uint8Array(makePng(300, 200, { seed: 2 }));
  const stl = new Uint8Array(Buffer.from(makeWingStlAscii()));
  const pdf = new Uint8Array(makePdf('x'));
  const bin = allBytes();
  doc.assets['assets/img/a.png'] = { alt: { en: 'A' }, kind: 'image' };
  const files = [
    { path: 'assets/img/a.png', bytes: png }, { path: 'assets/models/w.stl', bytes: stl },
    { path: 'assets/docs/d.pdf', bytes: pdf }, { path: 'assets/data/all.bin', bytes: bin },
  ];
  const before = gh.commitCount();
  const stages = [];
  const r = await publish({ api, branch: 'main', baseSha: s.headSha, doc, files, message: 'Test publish', onProgress: (p) => stages.push(p.stage) });
  assert.equal(gh.commitCount(), before + 1, 'one new commit');
  assert.equal(gh.head(), r.commitSha);
  assert.equal(gh.calls.filter((c) => c.method === 'PATCH').length, 1, 'branch moved once');
  assert.equal(gh.calls.filter((c) => c.method === 'POST' && c.path.endsWith('/git/commits')).length, 1);
  assert.equal(gh.calls.filter((c) => c.method === 'POST' && c.path.endsWith('/git/trees')).length, 1);
  assert.equal(gh.fileAt('CNAME').toString(), 'example.com\n', 'CNAME kept');
  assert.equal(gh.fileAt('index.html').toString(), '<!doctype html>', 'site code kept');
  for (const f of files) assert.ok(Buffer.from(f.bytes).equals(gh.fileAt(f.path)), `${f.path} identical`);
  for (const c of gh.calls.filter((x) => x.method === 'POST' && x.path.endsWith('/git/blobs'))) assert.equal(c.body.encoding, 'base64', 'every blob sent as base64');
  assert.equal(JSON.parse(gh.fileAt('data/content.json')).settings.tagline.en, 'Edited tagline');
  assert.equal(JSON.parse(gh.fileAt('data/version.json')).publishId, r.publishId);
  assert.deepEqual([...new Set(stages)], ['validate', 'check', 'upload', 'content', 'share', 'commit', 'done']);
});

test('conflict: branch changed elsewhere → refuses, writes nothing', async () => {
  const api = await freshRepo();
  const s = await loadRepoState(api, 'main');
  gh.externalCommit('data/content.json', seed.replace('Mohammed Hashem', 'Edited elsewhere'));
  const head = gh.head(); const writesBefore = gh.calls.filter((c) => c.method !== 'GET').length;
  await assert.rejects(publish({ api, branch: 'main', baseSha: s.headSha, doc: s.doc }), ConflictError);
  assert.equal(gh.head(), head, 'branch untouched');
  assert.equal(gh.calls.filter((c) => c.method !== 'GET').length, writesBefore, 'no writes at all');
});

test('conflict during publish (branch moves mid-way) → ConflictError, branch keeps the other edit', async () => {
  const api = await freshRepo();
  const s = await loadRepoState(api, 'main');
  gh.failNext('POST', /\/git\/commits$/, 'moveBranch');
  await assert.rejects(publish({ api, branch: 'main', baseSha: s.headSha, doc: s.doc }), ConflictError);
  assert.match(String(gh.calls.at(-1).path), /refs\/heads\/main|ref\/heads\/main/);
  assert.notEqual(gh.head(), s.headSha);
});

test('network failure keeps branch unchanged; retrying the same publish succeeds', async () => {
  const api = await freshRepo();
  const s = await loadRepoState(api, 'main');
  const doc = structuredClone(s.doc); doc.settings.tagline = { en: 'retry me' };
  const files = [{ path: 'assets/img/r.png', bytes: new Uint8Array(makePng(40, 40)) }];
  gh.failNext('POST', /\/git\/blobs$/, 'network');
  await assert.rejects(publish({ api, branch: 'main', baseSha: s.headSha, doc, files }), (e) => e instanceof GitHubError && e.kind === 'network');
  assert.equal(gh.head(), s.headSha);
  gh.failNext('PATCH', /refs\/heads/, 500);
  await assert.rejects(publish({ api, branch: 'main', baseSha: s.headSha, doc, files }), (e) => e.kind === 'server');
  assert.equal(gh.head(), s.headSha, 'failed ref update leaves the site as it was');
  const r = await publish({ api, branch: 'main', baseSha: s.headSha, doc, files });
  assert.equal(gh.head(), r.commitSha);
  assert.equal(JSON.parse(gh.fileAt('data/content.json')).settings.tagline.en, 'retry me');
});

test('token problems are reported precisely', async () => {
  await freshRepo();
  const bad = new GitHub({ token: 'nope', owner: gh.owner, repo: gh.repo, apiBase: gh.url });
  await assert.rejects(bad.getRepo(), (e) => e.kind === 'auth');
  const none = new GitHub({ token: '', owner: gh.owner, repo: gh.repo, apiBase: gh.url });
  await assert.rejects(none.getRepo(), (e) => e.kind === 'auth');
  const ro = new GitHub({ token: gh.readOnlyToken, owner: gh.owner, repo: gh.repo, apiBase: gh.url });
  const s = await loadRepoState(ro, 'main');
  await assert.rejects(publish({ api: ro, branch: 'main', baseSha: s.headSha, doc: s.doc }), (e) => e.kind === 'permission');
  assert.equal(gh.head(), s.headSha);
  const wrongRepo = new GitHub({ token: gh.token, owner: gh.owner, repo: 'other', apiBase: gh.url });
  await assert.rejects(wrongRepo.getRepo(), (e) => e.kind === 'notFound');
});

test('invalid content blocks publishing before any write', async () => {
  const api = await freshRepo();
  const s = await loadRepoState(api, 'main');
  const doc = structuredClone(s.doc); doc.projects[0].title = { en: '' };
  const n = gh.calls.length;
  await assert.rejects(publish({ api, branch: 'main', baseSha: s.headSha, doc }), (e) => e instanceof ValidationError && e.result.errors.length === 1);
  assert.equal(gh.calls.length, n, 'no API calls at all');
});

test('damaged upload is detected by read-back and nothing is published', async () => {
  const api = await freshRepo();
  const s = await loadRepoState(api, 'main');
  gh.opts.corruptNextBlob = true;
  await assert.rejects(publish({ api, branch: 'main', baseSha: s.headSha, doc: s.doc, files: [{ path: 'assets/img/c.png', bytes: new Uint8Array(makePng(20, 20)) }] }), VerifyError);
  assert.equal(gh.head(), s.headSha);
});

test('deleting uploaded files works; deleting site code is refused', async () => {
  const api = await freshRepo();
  let s = await loadRepoState(api, 'main');
  await publish({ api, branch: 'main', baseSha: s.headSha, doc: s.doc, files: [{ path: 'assets/img/x.png', bytes: new Uint8Array(makePng(10, 10)) }] });
  s = await loadRepoState(api, 'main');
  assert.ok(s.assets.has('assets/img/x.png'));
  await assert.rejects(publish({ api, branch: 'main', baseSha: s.headSha, doc: s.doc, deletePaths: ['index.html'] }), /Refusing/);
  await publish({ api, branch: 'main', baseSha: s.headSha, doc: s.doc, deletePaths: ['assets/img/x.png'] });
  assert.equal(gh.fileAt('assets/img/x.png'), null);
  assert.ok(gh.fileAt('CNAME'));
});
