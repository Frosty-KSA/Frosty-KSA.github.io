// Dashboard storage summary (admin/js/ui/storage.js): live vs after-publish totals, groups, largest, big files.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { storageSummary, BIG_FILE } from '../../admin/js/ui/storage.js';

const MB = 1048576;
test('storage summary counts live files, pending uploads (replacing live ones) and deletions', () => {
  const live = new Map([['assets/img/a.jpg', { size: 2 * MB }], ['assets/img/b.jpg', { size: 1 * MB }], ['assets/models/w.stl', { size: 30 * MB }], ['assets/docs/r.pdf', { size: 3 * MB }]]);
  const pending = new Map([['assets/img/c.webp', { size: MB / 2 }], ['assets/img/a.jpg', { size: MB }], ['assets/data/p.csv', { size: 1000 }]]);
  const s = storageSummary(live, pending, new Set(['assets/docs/r.pdf', 'assets/img/never-existed.png']));
  assert.equal(s.liveBytes, 36 * MB);
  assert.equal(s.nextBytes, 1 * MB + 1 * MB + 30 * MB + MB / 2 + 1000);
  assert.equal(s.addBytes, MB + MB / 2 + 1000);
  assert.equal(s.removeBytes, 3 * MB, 'only files that exist count as freed');
  assert.deepEqual(s.groups.map((g) => [g.id, g.count]), [['img', 3], ['models', 1], ['data', 1]]);
  assert.equal(s.largest[0].path, 'assets/models/w.stl');
  assert.deepEqual(s.big.map((f) => f.path), ['assets/models/w.stl']);
  assert.ok(30 * MB > BIG_FILE);
  const empty = storageSummary(new Map(), new Map(), new Set());
  assert.equal(empty.nextBytes, 0); assert.deepEqual(empty.groups, []);
});
