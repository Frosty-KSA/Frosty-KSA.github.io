// Forgiving CSV parser for engineering data (XFLR5 / ANSYS exports, Excel "CSV" in European locales, hand-made files).
// Handles: , ; tab | separators · decimal commas · quotes · BOM · CRLF · blank and comment lines ·
// units in the header ("V (m/s)", "Cd [-]"), in a separate units row, or inside cells ("20 m/s") ·
// bad rows are skipped and reported with their line number instead of breaking the chart.

const DELIMS = [',', ';', '\t', '|'];
const NUM = /^([-+]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][-+]?\d+)?)\s*(.*)$/;

/** Split one line into cells, respecting "quoted, cells" with "" escapes. */
export function splitLine(line, d) {
  const out = []; let cur = ''; let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) {
      if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch;
    } else if (ch === '"' && cur.trim() === '') { q = true; cur = ''; } else if (ch === d) { out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

function detectDelimiter(lines) {
  let best = { d: ',', score: -1, n: 1 };
  for (const d of DELIMS) {
    const counts = lines.slice(0, 30).map((l) => splitLine(l, d).length);
    const freq = new Map(); for (const c of counts) freq.set(c, (freq.get(c) || 0) + 1);
    const [n, times] = [...freq.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0] || [1, 0];
    if (n < 2) continue;
    const score = times / counts.length + n / 1000; // consistency first, then more columns
    if (score > best.score) best = { d, score, n };
  }
  return best.d;
}

/** Parse "1,5", "1.5", "2e-3", "20 m/s", "1,234.5". Returns { value, unit } or null when not a number. */
export function parseNumber(cell, decimalComma) {
  let s = String(cell).trim().replace(/−/g, '-').replace(/ /g, ' ');
  if (!s) return null;
  if (decimalComma) s = s.replace(/^([-+]?\d*),(\d)/, '$1.$2');
  else if (/^[-+]?\d{1,3}(,\d{3})+(\.\d+)?(\s|$)/.test(s)) s = s.replace(/,/g, ''); // thousands separators
  const m = s.match(NUM);
  if (!m) return null;
  const unit = m[2].trim();
  if (unit && !/^[^\d\s][^\d]{0,11}$/.test(unit)) return null; // "12abc34" is not a number with a unit
  return { value: Number(m[1]), unit };
}

/** "Velocity (m/s)" → { name: "Velocity", unit: "m/s" }; "Cd [-]" → { name: "Cd", unit: "" } */
export function splitHeader(h) {
  const m = String(h).trim().match(/^(.*?)\s*[([]\s*([^)\]]*)\s*[)\]]\s*$/);
  if (m && m[1]) return { name: m[1].trim(), unit: m[2].trim() === '-' ? '' : m[2].trim() };
  return { name: String(h).trim(), unit: '' };
}

const keyOf = (name, used) => {
  const base = String(name).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 30) || 'col';
  let k = base; let i = 2;
  while (used.has(k)) k = `${base}_${i++}`;
  used.add(k);
  return k;
};

/**
 * @returns {{ delimiter:string, decimalComma:boolean, columns:{key,name,unit,numeric}[], rows:(number|string|null)[][],
 *            bad:{line:number, reason:string}[], skipped:number, headerRows:number }}
 */
export function parseCsv(text, { maxRows = 200000 } = {}) {
  const raw = String(text || '').replace(/^﻿/, '').replace(/\r\n?/g, '\n').split('\n');
  if (raw.length > 1 && raw[raw.length - 1] === '') raw.pop(); // the final newline is not a blank line
  const lines = []; let skipped = 0;
  raw.forEach((l, i) => {
    if (!l.trim() || /^\s*(#|\/\/)/.test(l)) { skipped++; return; }
    lines.push({ n: i + 1, text: l });
  });
  if (!lines.length) return { delimiter: ',', decimalComma: false, columns: [], rows: [], bad: [], skipped, headerRows: 0, error: 'The file is empty.' };
  const delimiter = detectDelimiter(lines.map((l) => l.text));
  const cells = lines.map((l) => splitLine(l.text, delimiter));
  // decimal comma: only possible when the separator is not a comma (or the value was quoted)
  const sample = cells.slice(0, 200).flat();
  // (a comma-separated file can't also use decimal commas without quoting everything, so "1,234" there = thousands)
  const decimalComma = delimiter !== ',' && sample.some((c) => /^[-+]?\d*,\d+([eE][-+]?\d+)?(\s*[^\d.,\s].*)?$/.test(c));
  const isNum = (c) => parseNumber(c, decimalComma) !== null;
  const textRow = (r) => r.filter((c) => c !== '').length > 0 && r.filter((c) => c !== '' && !isNum(c)).length / r.filter((c) => c !== '').length > 0.5;

  // header rows: names, then optionally a row of units
  let headerRows = 0; let names = null; let units = null;
  if (textRow(cells[0])) { names = cells[0]; headerRows = 1; }
  if (names && cells[1] && cells[1].every((c) => c === '' || (!isNum(c) && c.length <= 14)) && cells[1].some((c) => c)) { units = cells[1]; headerRows = 2; }
  const modal = (arr) => { const m = new Map(); for (const x of arr) m.set(x, (m.get(x) || 0) + 1); return [...m.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] || 1; };
  const width = names ? names.length : modal(cells.slice(headerRows, headerRows + 200).map((r) => r.length));
  const used = new Set();
  const columns = Array.from({ length: width }, (_, i) => {
    const h = splitHeader(names?.[i] || `Column ${i + 1}`);
    const u = units?.[i]?.replace(/^[([]|[)\]]$/g, '').trim();
    return { key: keyOf(h.name, used), name: h.name, unit: (u && u !== '-' ? u : '') || h.unit, numeric: true };
  });

  // which columns are numeric (majority of non-empty cells)
  const body = cells.slice(headerRows);
  columns.forEach((col, i) => {
    const vals = body.slice(0, 500).map((r) => r[i]).filter((c) => c !== undefined && c !== '');
    col.numeric = vals.length > 0 && vals.filter(isNum).length / vals.length >= 0.6; // the odd typo becomes a reported bad row
  });

  const rows = []; const bad = []; const cellUnits = columns.map(() => new Map());
  body.forEach((r, j) => {
    const line = lines[j + headerRows].n;
    while (r.length > width && r[r.length - 1] === '') r.pop();
    if (r.length !== width && !(r.length < width && r.length >= 2 && r.every((c) => c !== ''))) {
      bad.push({ line, reason: `has ${r.length} value${r.length === 1 ? '' : 's'}, expected ${width}` }); return;
    }
    const out = []; let problem = null;
    for (let i = 0; i < width; i++) {
      const c = r[i] ?? '';
      if (!columns[i].numeric) { out.push(c); continue; }
      if (c === '' || /^(nan|n\/a|na|-)$/i.test(c)) { out.push(null); continue; }
      const p = parseNumber(c, decimalComma);
      if (!p || !Number.isFinite(p.value)) { problem = `“${c}” in ${columns[i].name} is not a number`; break; }
      if (p.unit) cellUnits[i].set(p.unit, (cellUnits[i].get(p.unit) || 0) + 1);
      out.push(p.value);
    }
    if (problem) bad.push({ line, reason: problem });
    else if (rows.length < maxRows) rows.push(out);
  });
  columns.forEach((col, i) => {
    if (!col.unit && cellUnits[i].size) col.unit = [...cellUnits[i].entries()].sort((a, b) => b[1] - a[1])[0][0];
  });
  return { delimiter, decimalComma, columns, rows, bad, skipped, headerRows };
}

/** A sensible first chart: x = first numeric column, up to 5 numeric series after it. */
export function defaultChartConfig(parsed) {
  const num = parsed.columns.filter((c) => c.numeric);
  const x = num[0];
  return {
    x: x ? { key: x.key, label: { en: x.name }, unit: x.unit } : { key: '', label: { en: '' }, unit: '' },
    series: num.slice(1, 6).map((c) => ({ key: c.key, name: { en: c.name }, unit: c.unit, visible: true })),
  };
}

export const DELIMITER_NAMES = { ',': 'comma', ';': 'semicolon', '\t': 'tab', '|': 'vertical bar' };
