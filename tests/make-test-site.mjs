// Builds a throwaway copy of the site in tests/.tmp/site with test media (git-ignored, never published).
// Usage: node tests/make-test-site.mjs   then   node tests/serve.mjs 8090 tests/.tmp/site
import { cpSync, mkdirSync, rmSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { makePng, makeWingStlAscii, makePdf } from './fixtures.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'tests', '.tmp', 'site');
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
for (const item of ['index.html', 'projects.html', 'project.html', 'print.html', '404.html', 'favicon.svg', 'robots.txt', 'css', 'js', 'lib', 'fonts', 'data', 'admin']) {
  try { cpSync(join(ROOT, item), join(OUT, item), { recursive: true }); } catch { /* optional */ }
}
const A = (p, buf) => { mkdirSync(join(OUT, p, '..'), { recursive: true }); writeFileSync(join(OUT, p), buf); };
A('assets/img/test-hero.png', makePng(1600, 900, { seed: 1 }));
A('assets/img/test-cfd.png', makePng(1200, 800, { seed: 3 }));
A('assets/img/test-photo.png', makePng(900, 1200, { seed: 5 }));
A('assets/models/test-wing.stl', makeWingStlAscii());
A('assets/docs/test-doc.pdf', makePdf('Test document for the PDF embed'));
// test chart data: European-style CSV (semicolons, decimal commas), units row, one bad row, blank lines
const csvRows = ['# test data, not real results', 'Velocity;Drag;Lift;Test Cd', 'm/s;N;N;-'];
for (let v = 5; v <= 30; v += 1) {
  if (v === 12) csvRows.push('12;oops;1,0;0,4');
  csvRows.push([v, (0.0011 * v * v).toFixed(4), (0.0019 * v * v).toFixed(4), (0.42 - v * 0.001).toFixed(3)].join(';').replace(/\./g, ','));
  if (v === 20) csvRows.push('');
}
A('assets/data/test-polar.csv', Buffer.from(csvRows.join('\r\n') + '\r\n'));
A('assets/img/test-before.png', makePng(1200, 675, { seed: 11 }));
A('assets/img/test-after.png', makePng(1200, 675, { seed: 12 }));

const doc = JSON.parse(readFileSync(join(OUT, 'data/content.json'), 'utf8'));
const meta = (alt, kind) => ({ alt: { en: alt }, kind, bytes: 0 });
doc.assets = {
  'assets/img/test-hero.png': meta('Test hero image', 'image'),
  'assets/img/test-cfd.png': meta('Test CFD plot', 'image'),
  'assets/img/test-photo.png': meta('Test photo', 'image'),
  'assets/models/test-wing.stl': meta('', 'model'),
  'assets/docs/test-doc.pdf': meta('', 'pdf'),
  'assets/data/test-polar.csv': meta('', 'csv'),
  'assets/img/test-before.png': { ...meta('Test before', 'image'), width: 1200, height: 675 },
  'assets/img/test-after.png': { ...meta('Test after', 'image'), width: 1200, height: 675 },
};
for (const [k, v] of Object.entries(doc.assets)) { try { v.bytes = statSync(join(OUT, k)).size; } catch { /* not written */ } }
const p = doc.projects.find((x) => x.slug === 'team-gamma');
p.hero = { asset: 'assets/img/test-hero.png', alt: { en: 'Test hero image' } };
p.gallery = [
  { id: 'g1', asset: 'assets/img/test-cfd.png', alt: { en: 'Test CFD plot' }, caption: { en: 'Test caption: Cd = 0.42 at 20 m/s' }, kind: 'cfd' },
  { id: 'g2', asset: 'assets/img/test-photo.png', alt: { en: 'Test photo' }, caption: { en: 'Test photo caption' }, kind: 'photo' },
];
p.models = [{ id: 'm1', asset: 'assets/models/test-wing.stl', preview: '', alt: { en: 'Test wing model' }, title: { en: 'Test NACA 0012 wing' } }];
p.comparisons = [{ id: 'cmp1', before: 'assets/img/test-before.png', after: 'assets/img/test-after.png', alt: { en: 'Test pressure plot, baseline and revised wing' },
  labelBefore: { en: 'Baseline' }, labelAfter: { en: 'Rev 4' }, caption: { en: 'Test comparison caption: Cp at 20 m/s' } }];
p.charts = [{ id: 'ch1', asset: 'assets/data/test-polar.csv', title: { en: 'Test forces vs speed' }, caption: { en: 'Test data, not real results.' },
  x: { key: 'velocity', label: { en: 'Velocity' }, unit: 'm/s' },
  series: [{ key: 'drag', name: { en: 'Drag' }, unit: 'N', visible: true }, { key: 'lift', name: { en: 'Lift' }, unit: 'N', visible: true }] }];
p.documents = [{ id: 'd1', asset: 'assets/docs/test-doc.pdf', title: { en: 'Test PDF' } }];
// one deliberately broken project to check the site skips it instead of failing
doc.projects.push({ id: 'p_broken01', status: 'published', title: null });
writeFileSync(join(OUT, 'data/content.json'), JSON.stringify(doc, null, 2));
console.log('Test site written to', OUT);

// Admin: let the test copy talk to the local mock GitHub API (tests/mock-github/run.mjs). The real admin cannot.
const adminHtml = join(OUT, 'admin', 'index.html');
try {
  writeFileSync(adminHtml, readFileSync(adminHtml, 'utf8').replace('connect-src \'self\' blob: https://api.github.com', 'connect-src \'self\' blob: https://api.github.com http://127.0.0.1:*'));
} catch { /* admin not built yet */ }
