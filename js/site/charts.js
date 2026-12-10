// Project page charts: the CSV is only downloaded when the chart comes near the screen.
import { h } from '../shared/dom.js';
import { t, loc } from '../shared/i18n.js';
import { parseCsv } from '../shared/csv.js';
import { renderChart } from '../shared/chart.js';
import { assetUrl } from './data.js';

export function renderChartBlock(c) {
  if (!c?.asset || !c.x?.key || !c.series?.length) return null;
  const box = h('div.chart-slot', h('p.chart__title', loc(c.title)), h('p.chart__status.mono', { role: 'status' }, t('chart.loading')));
  const load = async () => {
    try {
      const res = await fetch(assetUrl(c.asset));
      if (!res.ok) throw new Error(String(res.status));
      const parsed = parseCsv(await res.text());
      box.replaceChildren(renderChart(parsed, {
        title: loc(c.title), caption: loc(c.caption),
        x: { key: c.x.key, label: loc(c.x.label), unit: c.x.unit || '' },
        series: c.series.map((s) => ({ key: s.key, name: loc(s.name) || s.key, unit: s.unit || '', visible: s.visible !== false })),
      }, { table: t('chart.table'), rows: t('chart.rows'), keys: t('chart.keys'), keyHelp: t('chart.keyHelp'), empty: t('chart.empty') }));
    } catch {
      box.querySelector('.chart__status').textContent = t('chart.error');
    }
  };
  if (typeof IntersectionObserver === 'function') {
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); load(); } }, { rootMargin: '600px 0px' });
    io.observe(box);
  } else load();
  return box;
}
