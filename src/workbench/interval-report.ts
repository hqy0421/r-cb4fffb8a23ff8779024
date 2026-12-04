import type { Side } from '../model/section.js';
import { intervalArea, distribution } from '../topology/interval-report.js';
import { csv, quantity } from '../release/tables.js';
import type { SectionSource } from './inspection.js';
import { button, choose, download, facts, guarded, input, labelled, message, node, numeric, panel,
  row, sideChoices, sideNames, table } from './widgets.js';

export function intervalReportView(get: SectionSource): HTMLElement {
  const side = choose(sideChoices);
  const left = input('', 'number');
  const right = input('', 'number');
  const plot = node('div');
  const tabular = node('div');
  const status = message();
  const select = node('div');

  function current() {
    const a = numeric(left, '起始里程'), b = numeric(right, '终止里程');
    return { a, b, rows: intervalArea(get(), side.value as Side, a, b) };
  }

  function cells(record: ReturnType<typeof intervalArea>[number]) {
    return [record.label, quantity(record.area), quantity(record.minimum), quantity(record.maximum),
      quantity(record.lower), quantity(record.upper), record.sampleCount];
  }

  function show() {
    const { a, b, rows } = current();
    const metrics = rows.map(cells);
    select.replaceChildren(facts([['剖面', get().title], ['断块', sideNames[side.value as Side]],
      ['区间', a + '–' + b + ' m'], ['实距', quantity(b - a) + ' m']]));
    tabular.replaceChildren(table(['层体', '截面积（m²）', '最薄', '最厚', '浅端极值', '深端极值', '采样点'], metrics));
    const layers = get().units;
    const bars = distribution(rows).map (item => {
      const meter = node('meter');
      meter.min = 0;
      meter.max = 100;
      meter.value = item.ratio * 100;
      meter.setAttribute('aria-label', item.label + '面积占比');
      const color = node('span', item.label);
      color.style.borderLeft = '.45rem solid ' + layers.find(unit => unit.id === item.id)?.color;
      color.className = 'report-layer-label';
      return row(color, meter, node('span', quantity(item.ratio * 100) + ' %'));
    });
    plot.replaceChildren(node('h4', '分层面积占比'), ...bars);
  }

  function reset() {
    const positions = get().stations[side.value as Side];
    left.value = String(positions[0]);
    right.value = String(positions.at(-1));
    show();
  }

  function save() {
    const { a, b, rows } = current();
    const columns = ['剖面', '断块', '起始', '终止', '层体', '截面积', '最薄', '最厚', '浅端极值', '深端极值', '采样点'];
    download('interval-report.csv', csv(columns, rows.map(record => [get().title, record.side, a, b, ...cells(record)])),
      'text/csv;charset=utf-8');
  }
  side.addEventListener('change', guarded(status, reset));
  reset();
  return panel('区段地层统计', row(labelled('断块', side), labelled('起始里程', left), labelled('终止里程', right),
    button('计算区段统计', guarded(status, show)), button('使用整块范围', guarded(status, reset)),
    button('下载区段报告', guarded(status, save))), select, tabular, plot, status);
}
