// Charts in the project editor: upload a CSV, see how it was read (bad rows flagged), pick the axes and lines,
// and see the chart exactly as the site will draw it.
import { h, icon } from '../../../js/shared/dom.js';
import { newId } from '../../../js/shared/schema.js';
import { parseCsv, defaultChartConfig, DELIMITER_NAMES } from '../../../js/shared/csv.js';
import { renderChart, MAX_SERIES } from '../../../js/shared/chart.js';
import { touch, fileUrl } from '../state.js';
import { loc, text, field, section } from '../ui/fields.js';
import { listEditor } from '../ui/list-editor.js';
import { assetField } from '../ui/asset-picker.js';

export const emptyChart = () => ({ id: newId('ch'), asset: '', title: { en: '' }, caption: { en: '' },
  x: { key: '', label: { en: '' }, unit: '' }, series: [] });

const cache = new Map(); // asset path → parsed CSV (pending files never change under the same path: names carry a hash)
async function load(path) {
  if (!cache.has(path)) {
    cache.set(path, fetch(fileUrl(path)).then((r) => { if (!r.ok) throw new Error(`Could not read ${path.split('/').pop()} (${r.status}).`); return r.text(); }).then(parseCsv));
  }
  return cache.get(path);
}

function report(parsed) {
  const facts = [
    `${DELIMITER_NAMES[parsed.delimiter] || parsed.delimiter}-separated`,
    parsed.decimalComma ? 'decimal commas (1,5 = 1.5)' : 'decimal points',
    `${parsed.rows.length} data row${parsed.rows.length === 1 ? '' : 's'}`,
    parsed.headerRows === 2 ? 'names + units rows at the top' : parsed.headerRows ? 'column names in the first row' : 'no column names found',
    parsed.skipped ? `${parsed.skipped} blank/comment line${parsed.skipped === 1 ? '' : 's'} ignored` : '',
  ].filter(Boolean);
  const out = [h('p.chart-ed__facts', icon('check'), ` Read as: ${facts.join(' · ')}`)];
  if (parsed.bad.length) {
    out.push(h('div.cmp-check__warn', icon('alert'), h('div',
      h('p', h('b', `${parsed.bad.length} row${parsed.bad.length === 1 ? ' was' : 's were'} skipped`), ' — fix them in the file if they matter:'),
      h('ul.chart-ed__bad', parsed.bad.slice(0, 8).map((b) => h('li', `Line ${b.line}: ${b.reason}`))),
      parsed.bad.length > 8 && h('p', `…and ${parsed.bad.length - 8} more.`))));
  }
  const cols = parsed.columns;
  out.push(h('details.chart-ed__peek', h('summary', 'First rows of the file'),
    h('div.chart__scroll', h('table',
      h('thead', h('tr', cols.map((c) => h('th', c.unit ? `${c.name} (${c.unit})` : c.name, !c.numeric && h('small', ' text'))))),
      h('tbody', parsed.rows.slice(0, 6).map((r) => h('tr', r.map((v) => h('td', v == null ? '–' : String(v))))))))));
  return out;
}

function editor(c, parsed, redraw) {
  const nums = parsed.columns.filter((col) => col.numeric);
  if (!nums.length) return [h('p.field__error', 'No column in this file contains numbers, so it cannot be drawn.')];
  if (!nums.some((col) => col.key === c.x.key)) { // new file (or columns changed): start from a sensible default
    const d = defaultChartConfig(parsed);
    c.x = { key: d.x.key, label: d.x.label, unit: d.x.unit };
    c.series = d.series;
    touch();
  }
  const xSel = h('select', { onchange: () => {
    const col = nums.find((n) => n.key === xSel.value);
    c.x.key = col.key; c.x.label = { en: col.name }; c.x.unit = col.unit;
    c.series = c.series.filter((s) => s.key !== col.key);
    touch(); redraw(true);
  } }, nums.map((n) => h('option', { value: n.key, selected: n.key === c.x.key }, n.unit ? `${n.name} (${n.unit})` : n.name)));
  const xBox = h('fieldset.chart-ed__axis', h('legend', 'Along the bottom (x-axis)'),
    field('Column', xSel),
    h('div.inline-fields', loc(c.x, 'label', 'Axis name', { onInput: () => redraw() }), text(c.x, 'unit', 'Unit', { onInput: () => redraw() })));

  const rows = nums.filter((n) => n.key !== c.x.key).map((col) => {
    const s = c.series.find((x) => x.key === col.key);
    const on = h('input', { type: 'checkbox', checked: !!s, disabled: !s && c.series.length >= MAX_SERIES, 'aria-label': `Draw ${col.name}` });
    on.addEventListener('change', () => {
      if (on.checked) {
        const order = nums.map((n) => n.key);
        c.series.push({ key: col.key, name: { en: col.name }, unit: col.unit, visible: true });
        c.series.sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
      } else c.series = c.series.filter((x) => x.key !== col.key);
      touch(); redraw(true);
    });
    const slot = s ? c.series.indexOf(s) + 1 : 0;
    return h('div.chart-ed__line', { class: s ? '' : 'is-off' },
      h('label.chart-ed__pick', on, h('span.chart__swatch', { style: { background: slot ? `var(--s${slot})` : 'var(--line-2)' } }), h('b', col.name)),
      s && h('div.inline-fields',
        loc(s, 'name', 'Name on the chart', { onInput: () => redraw() }),
        text(s, 'unit', 'Unit', { onInput: () => redraw() }),
        field('At first', h('label.chart-ed__vis', h('input', { type: 'checkbox', checked: s.visible !== false,
          onchange: (e) => { s.visible = e.target.checked; touch(); redraw(); } }), ' shown'))));
  });
  const units = new Set(c.series.map((s) => s.unit || ''));
  return [xBox, h('fieldset.chart-ed__lines', h('legend', `Lines (up to ${MAX_SERIES})`),
    h('p.field__help', 'Each line gets its own colour, chosen so that colour-blind visitors can tell them apart. Visitors can hide and show lines.'),
    rows,
    units.size > 1 && h('p.cmp-check__warn', icon('alert'), ` These lines use different units (${[...units].map((u) => u || 'none').join(', ')}) but share one scale. A chart per unit is usually clearer.`))];
}

function chartRow(c, rerender) {
  const body = h('div.chart-ed__body');
  const preview = h('div.chart-ed__preview');
  const cfg = () => ({ title: c.title.en, caption: c.caption.en, x: { key: c.x.key, label: c.x.label.en, unit: c.x.unit },
    series: c.series.map((s) => ({ key: s.key, name: s.name.en || s.key, unit: s.unit, visible: s.visible !== false })) });
  let parsed = null; let timer = 0;
  const drawPreview = () => { if (parsed) preview.replaceChildren(h('p.field__label', 'Preview (as on the site)'), renderChart(parsed, cfg())); };
  const redraw = (full = false) => {
    if (full) { body.replaceChildren(...report(parsed), ...editor(c, parsed, redraw)); drawPreview(); return; }
    clearTimeout(timer); timer = setTimeout(drawPreview, 200);
  };
  if (c.asset) {
    body.append(h('p.field__help', 'Reading the file…'));
    load(c.asset).then((p) => { parsed = p; if (p.error) { body.replaceChildren(h('p.field__error', p.error)); return; } redraw(true); })
      .catch((e) => body.replaceChildren(h('p.field__error', e.message)));
  }
  return h('div.chart-ed',
    h('div.inline-fields', loc(c, 'title', 'Chart title (required)', { onInput: () => redraw() }),
      loc(c, 'caption', 'Note under the chart (optional)', { help: 'E.g. the test conditions or the source of the data.', onInput: () => redraw() })),
    assetField(c, 'asset', 'Data file (CSV)', 'csv', { onChange: () => { c.x.key = ''; rerender(); } }),
    body, preview);
}

export function chartsPanel(p) {
  p.charts ||= [];
  return section('Charts (CSV data)',
    h('p.field__help', 'Upload a CSV export (e.g. from XFLR5, ANSYS or Excel). Separators, decimal commas, units and blank lines are detected automatically.'),
    listEditor({
      items: p.charts, addLabel: 'Add chart', name: (c) => (c.title?.en ? `the chart “${c.title.en}”` : 'this chart'),
      create: emptyChart, render: (c, i, rerender) => chartRow(c, rerender),
    }));
}
