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

// ---- charts ----
import { niceTicks } from '../../js/shared/chart.js';
import { parseCsv } from '../../js/shared/csv.js';

const withChart = (ch) => {
  const d = seed();
  d.assets['assets/data/x.csv'] = { alt: { en: '' }, kind: 'csv' };
  d.projects[0].charts = [{ id: 'ch1', asset: 'assets/data/x.csv', title: { en: 'Drag vs speed' }, caption: { en: '' },
    x: { key: 'v', label: { en: 'Speed' }, unit: 'm/s' }, series: [{ key: 'd', name: { en: 'Drag' }, unit: 'N', visible: true }], ...ch }];
  return validateContent(d);
};

test('charts: a complete chart is valid', () => {
  const r = withChart({});
  assert.equal(r.ok, true, JSON.stringify(r.errors));
});

test('charts: missing file, title, x column or lines block publishing; >5 lines blocked; mixed units warn', () => {
  const has = (r, path) => r.errors.some((e) => e.path === path);
  assert.ok(has(withChart({ asset: '' }), 'projects[0].charts[0].asset'));
  assert.ok(has(withChart({ asset: 'assets/img/a.png' }), 'projects[0].charts[0].asset'));
  assert.ok(has(withChart({ title: { en: '' } }), 'projects[0].charts[0].title.en'));
  assert.ok(has(withChart({ x: { key: '', label: { en: '' }, unit: '' } }), 'projects[0].charts[0].x.key'));
  assert.ok(has(withChart({ series: [] }), 'projects[0].charts[0].series'));
  const six = Array.from({ length: 6 }, (_, i) => ({ key: `s${i}`, name: { en: `S${i}` }, unit: 'N' }));
  assert.ok(has(withChart({ series: six }), 'projects[0].charts[0].series'));
  const mixed = withChart({ series: [{ key: 'a', name: { en: 'A' }, unit: 'N' }, { key: 'b', name: { en: 'B' }, unit: '' }] });
  assert.equal(mixed.ok, true);
  assert.ok(mixed.warnings.some((w) => w.path === 'projects[0].charts[0].series' && /different units/.test(w.msg)));
});

test('niceTicks: round steps that cover the data', () => {
  const a = niceTicks(5, 30, 5);
  assert.deepEqual([a.lo, a.hi, a.step, a.dec], [5, 30, 5, 0]);
  const b = niceTicks(0.391, 0.415, 5);
  assert.ok(b.lo <= 0.391 && b.hi >= 0.415 && b.ticks.length >= 3 && b.ticks.length <= 8, JSON.stringify(b));
  assert.equal(b.dec, 3);
  const c = niceTicks(2, 2, 5); // flat line still gets a range
  assert.ok(c.lo < 2 && c.hi > 2);
});

test('test-site CSV: European format, units row, bad row reported', () => {
  const rows = ['# test', 'Velocity;Drag', 'm/s;N', '5;0,5', '12;oops', '', '6;0,7'];
  const r = parseCsv(rows.join('\r\n'));
  assert.equal(r.delimiter, ';'); assert.equal(r.decimalComma, true); assert.equal(r.headerRows, 2);
  assert.deepEqual(r.columns.map((c) => [c.key, c.unit]), [['velocity', 'm/s'], ['drag', 'N']]);
  assert.deepEqual(r.rows, [[5, 0.5], [6, 0.7]]);
  assert.deepEqual(r.bad.map((b) => b.line), [5]);
});

// ---- templates ----
import { TEMPLATE_INFO, templateFields } from '../../js/shared/templates.js';
import { emptyProject, TEMPLATES } from '../../js/shared/schema.js';

test('templates: every template in the schema list exists, and blank adds nothing', () => {
  assert.deepEqual(Object.keys(TEMPLATE_INFO).sort(), [...TEMPLATES].sort());
  assert.deepEqual(templateFields('blank', seed()), { template: 'blank' });
});

test('templates: only headings and [PLACEHOLDER] prompts — no invented facts, tools, stats or media', () => {
  const doc = seed();
  for (const id of TEMPLATES.filter((t) => t !== 'blank')) {
    const f = templateFields(id, doc);
    const p = emptyProject({ title: { en: 'X' }, ...f });
    // every non-heading line of the body is a placeholder
    const lines = p.body.en.split('\n').filter((l) => l.trim() && !l.startsWith('## '));
    assert.ok(lines.length > 0 && lines.every((l) => /^\[PLACEHOLDER: .+\]$/.test(l)), `${id}: ${lines.find((l) => !/^\[PLACEHOLDER/.test(l))}`);
    for (const k of ['cardText', 'summary', 'role', 'period']) assert.match(p[k].en, /^\[PLACEHOLDER: /, `${id}.${k}`);
    p.results.forEach((r) => assert.match(r.text.en, /^\[PLACEHOLDER: /));
    assert.deepEqual([p.tools, p.stats, p.gallery, p.models, p.charts].map((x) => x.length), [0, 0, 0, 0, 0], id);
    assert.equal(p.status, 'draft');
    assert.ok(doc.categories.some((c) => c.id === p.primaryCategory), `${id} category ${p.primaryCategory}`);
    // a templated project passes validation (placeholders are allowed; they are listed on the dashboard)
    const d = seed(); d.projects.push(p);
    const r = validateContent(d);
    assert.equal(r.ok, true, `${id}: ${JSON.stringify(r.errors)}`);
  }
});

test('templates: car and competition templates prompt for regional AND national results', () => {
  for (const id of ['f1car', 'competition']) {
    const res = templateFields(id, seed()).results.map((r) => r.text.en).join(' ');
    assert.match(res, /national/i, id);
  }
});

test('templates: a category the site does not have is left empty instead of invented', () => {
  const d = seed(); d.categories = d.categories.filter((c) => c.id !== 'cfd');
  const f = templateFields('cfd', d);
  assert.equal(f.primaryCategory, ''); assert.deepEqual(f.categories, []);
});
