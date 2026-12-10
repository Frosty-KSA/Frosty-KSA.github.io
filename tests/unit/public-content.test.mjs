import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripLine, stripText, forPublic } from '../../js/shared/public-content.js';

test('stripLine removes markers and tidies what is around them', () => {
  assert.equal(stripLine('from the whole university ([PLACEHOLDER: university name]). Next.'), 'from the whole university. Next.');
  assert.equal(stripLine('[PLACEHOLDER: years]'), '');
  assert.equal(stripLine('Built in [PLACEHOLDER: year], tested'), 'Built in, tested');
  assert.equal(stripLine('No marker here (kept)'), 'No marker here (kept)');
});

test('stripText drops placeholder-only lines, empty headings and bullets, keeps real text untouched', () => {
  assert.equal(stripText('## A\nReal.\n\n[PLACEHOLDER: more]'), '## A\nReal.');
  assert.equal(stripText('## A\nReal.\n\n## B\n[PLACEHOLDER: details]\n\n## C\nMore.'), '## A\nReal.\n\n## C\nMore.');
  assert.equal(stripText('## A\n### A1\n[PLACEHOLDER: x]\n## B\nText'), '## B\nText');
  assert.equal(stripText('- one\n- [PLACEHOLDER: two]\n- three'), '- one\n- three');
  const plain = '## Unchanged\n\nNo markers: (a) [link](https://x.y) and [ ] boxes.';
  assert.equal(stripText(plain), plain);
});

test('forPublic: the real content has no marker left, items that were only markers are gone, nothing else changes', () => {
  const doc = JSON.parse(readFileSync(new URL('../../data/content.json', import.meta.url), 'utf8'));
  const before = JSON.stringify(doc);
  const out = forPublic(doc);
  assert.equal(JSON.stringify(doc), before, 'input is not modified');
  assert.ok(!/\[PLACEHOLDER/i.test(JSON.stringify(out)));
  // items whose title was a marker are left out; filled ones stay
  assert.ok(out.timeline.every((e) => e.title.en.trim()));
  assert.equal(out.timeline.length, doc.timeline.filter((e) => !/PLACEHOLDER/.test(e.title.en)).length);
  assert.equal(out.certificates.length, doc.certificates.filter((c) => !/PLACEHOLDER/.test(c.title.en)).length);
  // projects are all kept, with the same ids and order; text without markers is identical
  assert.deepEqual(out.projects.map((p) => p.id), doc.projects.map((p) => p.id));
  doc.projects.forEach((p, i) => { if (!/PLACEHOLDER/.test(JSON.stringify(p))) assert.deepEqual(out.projects[i], p); });
});

test('forPublic: a filled-in item appears as it is (nothing to switch on)', () => {
  const doc = {
    settings: { tagline: { en: '[PLACEHOLDER: tagline]' } },
    certificates: [{ id: 'c1', status: 'published', title: { en: '[PLACEHOLDER: title]' }, date: { en: '[PLACEHOLDER: date]' } }],
    projects: [{ id: 'p_aaaaaaaa', period: { en: '[PLACEHOLDER: years]' }, results: [{ id: 'r', text: { en: '[PLACEHOLDER: result]' } }], stats: [] }],
  };
  const hidden = forPublic(doc);
  assert.equal(hidden.settings.tagline.en, '');
  assert.equal(hidden.certificates.length, 0);
  assert.equal(hidden.projects[0].period.en, '');
  assert.equal(hidden.projects[0].results.length, 0);
  doc.settings.tagline.en = 'Filled tagline';
  doc.certificates[0].title.en = 'Fusion 360 Certificate'; doc.certificates[0].date.en = '2024';
  doc.projects[0].period.en = '2025';
  const shown = forPublic(doc);
  assert.equal(shown.settings.tagline.en, 'Filled tagline');
  assert.equal(shown.certificates[0].title.en, 'Fusion 360 Certificate');
  assert.equal(shown.projects[0].period.en, '2025');
});
