// Phase 2 logic: comparisons (validation + image pair checks).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateContent } from '../../js/shared/validate.js';
import { pairProblems } from '../../admin/js/ui/align.js';

const seed = () => JSON.parse(readFileSync(new URL('../../data/content.json', import.meta.url), 'utf8'));
const withComparison = (cmp, sizes = {}) => {
  const d = seed();
  d.assets['assets/img/a.png'] = { alt: { en: 'a' }, kind: 'image', ...sizes.a };
  d.assets['assets/img/b.png'] = { alt: { en: 'b' }, kind: 'image', ...sizes.b };
  d.projects[0].comparisons = [{ id: 'cmp1', before: 'assets/img/a.png', after: 'assets/img/b.png', alt: { en: 'Baseline vs rev 4' }, labelBefore: { en: 'Baseline' }, labelAfter: { en: 'Rev 4' }, caption: { en: '' }, ...cmp }];
  return validateContent(d);
};

test('comparisons: a complete pair is valid', () => {
  const r = withComparison({}, { a: { width: 1600, height: 900 }, b: { width: 1600, height: 900 } });
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.warnings.filter((w) => w.path.includes('comparisons')).length, 0);
});

test('comparisons: missing image or alt text blocks publishing', () => {
  assert.ok(withComparison({ after: '' }).errors.some((e) => e.path === 'projects[0].comparisons[0].after'));
  assert.ok(withComparison({ before: '' }).errors.some((e) => e.path === 'projects[0].comparisons[0].before'));
  assert.ok(withComparison({ alt: { en: ' ' } }).errors.some((e) => e.path === 'projects[0].comparisons[0].alt'));
  assert.ok(withComparison({ after: 'assets/img/../../x.png' }).errors.some((e) => e.path === 'projects[0].comparisons[0].after'));
});

test('comparisons: different image shapes give a warning (not an error)', () => {
  const r = withComparison({}, { a: { width: 1600, height: 900 }, b: { width: 1200, height: 900 } });
  assert.equal(r.ok, true);
  assert.ok(r.warnings.some((w) => w.path === 'projects[0].comparisons[0].after' && /different shapes/.test(w.msg)));
});

test('pairProblems: shape mismatch, size mismatch, and a perfect pair', () => {
  assert.match(pairProblems({ w: 1600, h: 900 }, { w: 1200, h: 900 })[0], /Different shapes/);
  assert.match(pairProblems({ w: 1600, h: 900 }, { w: 800, h: 450 })[0], /Different sizes/);
  assert.deepEqual(pairProblems({ w: 1600, h: 900 }, { w: 1600, h: 900 }), []);
  assert.deepEqual(pairProblems(null, { w: 1, h: 1 }), []);
});
