// The admin panel links to README anchors: keep them in sync with the headings.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TOKEN_HELP_URL } from '../../admin/js/github-api.js';

const md = readFileSync(new URL('../../README.md', import.meta.url), 'utf8');
const slug = (s) => s.trim().toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').replace(/\s/g, '-');
const anchors = new Set([...md.matchAll(/^#{1,6} (.+)$/gm)].map((m) => slug(m[1])));

test('README has every section the admin panel and README itself link to', () => {
  assert.ok(anchors.has(TOKEN_HELP_URL.split('#')[1]), `token help anchor #${TOKEN_HELP_URL.split('#')[1]}`);
  for (const [, a] of md.matchAll(/\]\(#([^)]+)\)/g)) assert.ok(anchors.has(a), `internal link #${a}`);
  assert.ok(anchors.has('repository-size'), 'dashboard refers to "Repository size"');
  for (const topic of ['Expiration', 'Log out', 'Restore', 'GoatCounter', 'Delete it immediately', 'content.json']) assert.ok(md.includes(topic), topic);
  assert.doesNotMatch(md, /github_pat_[A-Za-z0-9_]{20,}/, 'no real token in the README');
});
