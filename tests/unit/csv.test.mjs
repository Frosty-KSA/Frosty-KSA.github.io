import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCsv, parseNumber, splitHeader, defaultChartConfig } from '../../js/shared/csv.js';

const cols = (r) => r.columns.map((c) => `${c.name}|${c.unit}|${c.numeric ? 'n' : 't'}`);

test('plain comma CSV with units in the header', () => {
  const r = parseCsv('Velocity (m/s),Drag [N],Cd [-]\n10,0.12,0.41\n20,0.47,0.40\n');
  assert.equal(r.delimiter, ','); assert.equal(r.decimalComma, false);
  assert.deepEqual(cols(r), ['Velocity|m/s|n', 'Drag|N|n', 'Cd||n']);
  assert.deepEqual(r.rows, [[10, 0.12, 0.41], [20, 0.47, 0.40]]);
  assert.deepEqual(r.bad, []);
});

test('European Excel export: semicolons, decimal commas, BOM, CRLF, blank lines', () => {
  const r = parseCsv('\uFEFFalpha;CL;CD\r\n\r\n-2;0,15;0,0091\r\n0;0,38;0,0087\r\n\r\n2;0,61;0,0095\r\n');
  assert.equal(r.delimiter, ';'); assert.equal(r.decimalComma, true);
  assert.deepEqual(r.rows, [[-2, 0.15, 0.0091], [0, 0.38, 0.0087], [2, 0.61, 0.0095]]);
  assert.equal(r.skipped, 2);
});

test('tab separated with a separate units row and comment lines (XFLR5-style)', () => {
  const r = parseCsv('# XFLR5 polar\n# Re = 200000\nalpha\tCL\tCD\ndeg\t-\t-\n-1\t0.2\t0.01\n1\t0.4\t0.011\n');
  assert.equal(r.delimiter, '\t'); assert.equal(r.headerRows, 2);
  assert.deepEqual(cols(r), ['alpha|deg|n', 'CL||n', 'CD||n']);
  assert.equal(r.rows.length, 2); assert.equal(r.skipped, 2);
});

test('units written inside cells become the column unit', () => {
  const r = parseCsv('Speed,Force\n10 m/s,1.2 N\n20 m/s,4.8 N\n');
  assert.deepEqual(cols(r), ['Speed|m/s|n', 'Force|N|n']);
  assert.deepEqual(r.rows, [[10, 1.2], [20, 4.8]]);
});

test('bad rows are skipped and reported with their line numbers; missing values allowed', () => {
  const r = parseCsv('x,y\n1,2\n2,abc\n3\n4,\n5,6,7\n6,7\n');
  assert.deepEqual(r.rows, [[1, 2], [4, null], [6, 7]]);
  assert.deepEqual(r.bad.map((b) => b.line), [3, 4, 6]);
  assert.match(r.bad[0].reason, /“abc” in y is not a number/);
  assert.match(r.bad[1].reason, /has 1 value, expected 2/);
});

test('no header: columns get default names; quoted cells and scientific notation', () => {
  const r = parseCsv('1,2.5e-3,"7"\n2,3E-3,"8"\n');
  assert.deepEqual(r.columns.map((c) => c.name), ['Column 1', 'Column 2', 'Column 3']);
  assert.deepEqual(r.rows, [[1, 0.0025, 7], [2, 0.003, 8]]);
});

test('text columns are kept as labels, not numbers; thousands separators', () => {
  const r = parseCsv('run,mass,"note"\nA,"1,234.5",ok\nB,"2,000",check later\n');
  assert.deepEqual(cols(r), ['run||t', 'mass||n', 'note||t']);
  assert.deepEqual(r.rows, [['A', 1234.5, 'ok'], ['B', 2000, 'check later']]);
});

test('number and header helpers', () => {
  assert.deepEqual(parseNumber('−3,5', true), { value: -3.5, unit: '' });
  assert.deepEqual(parseNumber('12 %', false), { value: 12, unit: '%' });
  assert.equal(parseNumber('12abc34', false), null);
  assert.deepEqual(splitHeader('Lift coefficient [ - ]'), { name: 'Lift coefficient', unit: '' });
  assert.equal(parseCsv('').error, 'The file is empty.');
});

test('default chart: first numeric column on x, up to 5 series', () => {
  const r = parseCsv('t,a,b,c,d,e,f\n' + '1,2,3,4,5,6,7\n');
  const cfg = defaultChartConfig(r);
  assert.equal(cfg.x.key, 't'); assert.equal(cfg.series.length, 5);
  assert.deepEqual(cfg.series.map((s) => s.key), ['a', 'b', 'c', 'd', 'e']);
});
