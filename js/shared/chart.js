// Line chart for CSV data, shared by the site and the admin preview. Own SVG code (no library).
// One y-axis only. Colours are 5 fixed, colour-blind-checked slots (--s1…--s5 in CSS, per theme); a series keeps its
// colour when others are hidden. Legend buttons toggle series; crosshair tooltip on hover/touch and arrow keys;
// the same numbers are available as a table. Always left-to-right.
import { h } from './dom.js';

export const MAX_SERIES = 5;
const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, ...kids) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) el.setAttribute(k, v);
  for (const k of kids.flat()) if (k != null) el.append(k);
  return el;
};

export function niceTicks(min, max, count = 5) {
  if (!Number.isFinite(min) || !Number.isFinite(max)) { min = 0; max = 1; }
  if (min === max) { const d = Math.abs(min) * 0.1 || 1; min -= d; max += d; }
  const raw = (max - min) / Math.max(1, count);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const n = raw / mag;
  const step = (n < 1.5 ? 1 : n < 3 ? 2 : n < 7 ? 5 : 10) * mag;
  const lo = Math.floor(min / step + 1e-9) * step; const hi = Math.ceil(max / step - 1e-9) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.abs(v) < step / 1e6 ? 0 : v);
  return { lo, hi, step, ticks, dec: decimalsOf(step) };
}
const decimalsOf = (step) => { const t = step.toPrecision(6).replace(/0+$/, '').split('.')[1]; return t ? Math.min(10, t.length) : 0; };
const fmtTick = (v, dec) => v.toLocaleString('en', { minimumFractionDigits: dec, maximumFractionDigits: dec });
export const fmtValue = (v) => (v == null || !Number.isFinite(v) ? '–' : v.toLocaleString('en', { maximumSignificantDigits: 5 }));
const withUnit = (name, unit) => (unit ? `${name} (${unit})` : name);

/**
 * @param parsed  result of parseCsv
 * @param cfg     { title, caption, x:{key,label,unit}, series:[{key,name,unit,visible}] } with plain strings
 * @param text    { table, rows, keys, empty } UI strings (already translated)
 */
export function renderChart(parsed, cfg, text = {}) {
  const colIndex = new Map(parsed.columns.map((c, i) => [c.key, i]));
  const xi = colIndex.get(cfg.x?.key);
  const series = (cfg.series || []).filter((sr) => colIndex.has(sr.key)).slice(0, MAX_SERIES)
    .map((sr, i) => ({ ...sr, slot: i + 1, idx: colIndex.get(sr.key), on: sr.visible !== false }));
  const rows = xi == null ? [] : parsed.rows.filter((r) => typeof r[xi] === 'number');
  const fig = h('figure.chart', { dir: 'ltr', dataset: { ltrIsland: '' } });
  if (cfg.title) fig.append(h('figcaption.chart__title', cfg.title));
  if (!rows.length || !series.length) { fig.append(h('p.chart__empty.mono', text.empty || 'No data to show.')); return fig; }

  const xLabel = withUnit(cfg.x.label || parsed.columns[xi].name, cfg.x.unit);
  const units = [...new Set(series.map((sr) => sr.unit || ''))];
  const yTitle = series.length === 1 ? withUnit(series[0].name, series[0].unit) : units.length === 1 && units[0] ? `(${units[0]})` : '';
  const legend = series.length > 1 ? h('div.chart__legend', { role: 'group', 'aria-label': text.keys || 'Series' }) : null;
  const ylab = h('p.chart__ylabel', yTitle);
  const plot = h('div.chart__plot', { tabindex: 0, role: 'group', 'aria-label': `${cfg.title || ''} ${text.keyHelp || ''}`.trim() });
  const tip = h('div.chart__tip', { hidden: true });
  const live = h('p.sr-only', { 'aria-live': 'polite' });
  plot.append(tip);
  fig.append(...[legend, ylab, plot, h('p.chart__xlabel', xLabel), live].filter(Boolean));
  if (cfg.caption) fig.append(h('p.chart__caption', cfg.caption));
  fig.append(dataTable(rows, xi, xLabel, series, text));

  let geom = null; let cursor = -1;
  const visible = () => series.filter((sr) => sr.on);
  if (legend) {
    for (const sr of series) {
      const b = h('button.chart__key', { type: 'button', 'aria-pressed': String(sr.on) },
        h('span.chart__swatch', { style: { background: `var(--s${sr.slot})` }, 'aria-hidden': 'true' }), withUnit(sr.name, units.length > 1 ? sr.unit : ''));
      b.addEventListener('click', () => {
        if (sr.on && visible().length === 1) return; // keep at least one line
        sr.on = !sr.on; b.setAttribute('aria-pressed', String(sr.on)); draw();
      });
      legend.append(b);
    }
  }

  function draw() {
    const W = Math.max(260, Math.round(plot.clientWidth || 640));
    const H = Math.round(Math.min(420, Math.max(220, W * 0.5)));
    const vis = visible();
    let xmin = Infinity; let xmax = -Infinity; let ymin = Infinity; let ymax = -Infinity;
    for (const r of rows) {
      xmin = Math.min(xmin, r[xi]); xmax = Math.max(xmax, r[xi]);
      for (const sr of vis) { const v = r[sr.idx]; if (typeof v === 'number') { ymin = Math.min(ymin, v); ymax = Math.max(ymax, v); } }
    }
    const xt = niceTicks(xmin, xmax, Math.max(3, Math.min(10, Math.floor(W / 90))));
    const yt = niceTicks(ymin, ymax, H < 280 ? 4 : 5);
    const yLabels = yt.ticks.map((v) => fmtTick(v, yt.dec));
    const direct = vis.length >= 2 && vis.length <= 4 && W >= 560;
    const m = { t: 12, b: 26, l: Math.max(...yLabels.map((l) => l.length)) * 7 + 14,
      r: direct ? Math.min(140, Math.max(...vis.map((sr) => sr.name.length)) * 7 + 26) : 14 };
    const pw = W - m.l - m.r; const ph = H - m.t - m.b;
    const X = (v) => m.l + ((v - xt.lo) / (xt.hi - xt.lo)) * pw;
    const Y = (v) => m.t + ph - ((v - yt.lo) / (yt.hi - yt.lo)) * ph;
    const stride = Math.max(1, Math.ceil(rows.length / (pw * 2)));
    const grid = s('g', { class: 'chart__grid' },
      yt.ticks.map((v) => s('line', { x1: m.l, x2: m.l + pw, y1: Y(v), y2: Y(v) })),
      s('line', { class: 'chart__base', x1: m.l, x2: m.l + pw, y1: m.t + ph, y2: m.t + ph }));
    const axis = s('g', { class: 'chart__axis' },
      yt.ticks.map((v, i) => s('text', { x: m.l - 8, y: Y(v), 'text-anchor': 'end', 'dominant-baseline': 'middle' }, yLabels[i])),
      xt.ticks.map((v) => s('text', { x: X(v), y: m.t + ph + 18, 'text-anchor': 'middle' }, fmtTick(v, xt.dec))));
    const lines = s('g', { class: 'chart__lines' }, vis.map((sr) => {
      let d = ''; let pen = false;
      rows.forEach((r, i) => {
        if (i % stride && i !== rows.length - 1) return;
        const v = r[sr.idx];
        if (typeof v !== 'number') { pen = false; return; }
        d += `${pen ? 'L' : 'M'}${X(r[xi]).toFixed(1)},${Y(v).toFixed(1)}`; pen = true;
      });
      return s('path', { d, style: `stroke: var(--s${sr.slot})` });
    }));
    const marks = rows.length <= 30 && pw / rows.length >= 14 ? s('g', { class: 'chart__marks' }, vis.flatMap((sr) => rows.filter((r) => typeof r[sr.idx] === 'number')
      .map((r) => s('circle', { cx: X(r[xi]), cy: Y(r[sr.idx]), r: 4, style: `fill: var(--s${sr.slot})` })))) : null;
    const labels = direct ? endLabels(vis, rows, xi, X, Y) : null;
    const cross = s('g', { class: 'chart__cross', visibility: 'hidden' }, s('line', { y1: m.t, y2: m.t + ph }));
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H, 'aria-hidden': 'true' }, grid, axis, lines, marks, labels, cross);
    plot.querySelector('svg')?.remove();
    plot.prepend(svg);
    geom = { X, Y, m, pw, ph, W, cross, vis };
    if (cursor >= 0) show(cursor);
  }

  function nearest(px) {
    let best = 0; let dist = Infinity;
    rows.forEach((r, i) => { const d = Math.abs(geom.X(r[xi]) - px); if (d < dist) { dist = d; best = i; } });
    return best;
  }
  function show(i) {
    cursor = i;
    const r = rows[i]; const { X, Y, cross, vis, W } = geom;
    const x = X(r[xi]);
    cross.setAttribute('visibility', 'visible');
    cross.querySelector('line').setAttribute('x1', x); cross.querySelector('line').setAttribute('x2', x);
    cross.querySelectorAll('circle').forEach((c) => c.remove());
    for (const sr of vis) if (typeof r[sr.idx] === 'number') cross.append(s('circle', { cx: x, cy: Y(r[sr.idx]), r: 5, style: `fill: var(--s${sr.slot})` }));
    tip.replaceChildren(h('p.chart__tip-x', `${xLabel}: ${fmtValue(r[xi])}`),
      ...vis.map((sr) => h('p.chart__tip-row', h('span.chart__swatch', { style: { background: `var(--s${sr.slot})` } }),
        h('span', sr.name), h('b', `${fmtValue(r[sr.idx])}${sr.unit ? ` ${sr.unit}` : ''}`))));
    tip.hidden = false;
    const tw = tip.offsetWidth;
    tip.style.left = `${x + 14 + tw > W ? Math.max(0, x - 14 - tw) : x + 14}px`;
    live.textContent = tip.textContent.replace(/([a-z)])(\d|–)/gi, '$1 $2');
  }
  const hide = () => { cursor = -1; tip.hidden = true; geom?.cross.setAttribute('visibility', 'hidden'); };
  plot.addEventListener('pointermove', (e) => { if (!geom) return; const r = plot.getBoundingClientRect(); show(nearest(e.clientX - r.left)); });
  plot.addEventListener('pointerdown', (e) => { if (!geom) return; const r = plot.getBoundingClientRect(); show(nearest(e.clientX - r.left)); });
  plot.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') hide(); });
  plot.addEventListener('blur', hide);
  plot.addEventListener('keydown', (e) => {
    const k = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: 1, ArrowDown: -1, Home: -Infinity, End: Infinity }[e.key];
    if (k === undefined) { if (e.key === 'Escape') hide(); return; }
    e.preventDefault();
    const step = Math.max(1, Math.round(rows.length / 50)) * (e.shiftKey ? 5 : 1);
    const next = k === -Infinity ? 0 : k === Infinity ? rows.length - 1 : Math.max(0, Math.min(rows.length - 1, (cursor < 0 ? 0 : cursor + k * step)));
    show(next);
  });
  if (typeof ResizeObserver === 'function') {
    let last = 0;
    new ResizeObserver(() => { const w = plot.clientWidth; if (w && Math.abs(w - last) > 1) { last = w; draw(); } }).observe(plot);
  } else requestAnimationFrame(draw);
  fig.redraw = draw;
  return fig;
}

/** Name labels at the end of each line; one that would collide with another is left out (the legend still names it). */
function endLabels(vis, rows, xi, X, Y) {
  const items = vis.map((sr) => {
    for (let i = rows.length - 1; i >= 0; i--) if (typeof rows[i][sr.idx] === 'number') return { sr, x: X(rows[i][xi]), y: Y(rows[i][sr.idx]) };
    return null;
  }).filter(Boolean).sort((a, b) => a.y - b.y);
  const kept = [];
  for (const it of items) if (!kept.some((k) => Math.abs(k.y - it.y) < 15)) kept.push(it);
  return s('g', { class: 'chart__ends' }, kept.map((it) => s('g', {},
    s('line', { x1: it.x + 6, x2: it.x + 16, y1: it.y, y2: it.y, style: `stroke: var(--s${it.sr.slot})` }),
    s('text', { x: it.x + 20, y: it.y, 'dominant-baseline': 'middle' }, it.sr.name))));
}

function dataTable(rows, xi, xLabel, series, text) {
  const LIMIT = 200;
  const body = rows.slice(0, LIMIT).map((r) => h('tr', h('td', fmtValue(r[xi])), series.map((sr) => h('td', fmtValue(r[sr.idx])))));
  return h('details.chart__table',
    h('summary', text.table || 'Show the numbers as a table'),
    h('div.chart__scroll', h('table',
      h('thead', h('tr', h('th', { scope: 'col' }, xLabel), series.map((sr) => h('th', { scope: 'col' }, withUnit(sr.name, sr.unit))))),
      h('tbody', body))),
    rows.length > LIMIT && h('p.muted', (text.rows || '{n} of {total} rows shown').replace('{n}', LIMIT).replace('{total}', rows.length)));
}
