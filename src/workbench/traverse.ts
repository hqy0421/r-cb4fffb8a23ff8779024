import { nearestStation } from '../model/inspection.js';
import type { Side } from '../model/section.js';
import { curveLength, traverse } from '../model/traverse.js';
import { csv, quantity } from '../release/tables.js';
import type { Locate } from './analysis.js';
import type { SectionSource } from './inspection.js';
import { button, choose, download, facts, guarded, input, labelled, message, node, numeric, panel, refill,
  row, sideChoices, sideNames, table } from './widgets.js';

export function traverseView(get: SectionSource, locate: Locate): HTMLElement {
  const block = choose(sideChoices), horizon = choose([]);
  const from = input('', 'number'), through = input('', 'number'), step = input('10','number');
  const status = message(), meta = node('div'), values = node('div');
  let cursor = 0;
  let records: ReturnType<typeof traverse> = [];
  const page = 35;

  function data() {
    return traverse(get(), block.value as Side, horizon.value, numeric(from, '起点里程'),
      numeric(through, '终点里程'), numeric(step, '采样步长'));
  }

  function render(): void {
    const length = curveLength(records);
    const current = records.slice(cursor, cursor + page);
    const cell = (change: number, title: string, active: boolean) => {
      const item = button(title, () => { cursor += change; render(); });
      item.disabled = !active;
      return item;
    };
    const bounds = records.map(item => item.depth);
    const summary: Array<[string, string | number]> = [
      ['采样点数', records.length], ['采样折线估计长度', quantity(length) + ' m'],
    ];
    if (bounds.length) {
      summary.push(['最浅样点', quantity(Math.min(...bounds)) + ' m']);
      summary.push(['最深样点', quantity(Math.max(...bounds)) + ' m']);
    }
    meta.replaceChildren(facts(summary));
    values.replaceChildren(table(['断块', '里程', '深度', '高程', '导航'], current.map(item => [
      sideNames[item.side], quantity(item.station), quantity(item.depth), quantity(item.elevation),
      button('定位实测站', () => locate(item.side, nearestStation(get(), item.side, item.station), horizon.value)),
    ])), row(cell(-page, '上页', cursor > 0), node('span',
      records.length ? (cursor + 1) + '–' + (cursor + current.length) : '暂无数据'),
    cell(page, '下页', cursor + page < records.length)));
  }

  function run() {
    records = data();
    cursor = 0;
    render();
  }

  function reset() {
    const section = get();
    const stations = section.stations[block.value as Side];
    from.value = String(stations[0]);
    through.value = String(stations.at(-1));
    refill(horizon, section.horizons.map(item => [item.id, item.label]));
    run();
  }

  function save() {
    const result = data();
    download('horizon-samples.csv', csv(['剖面', '层界', '断块', '里程', '深度', '高程'],
      result.map(item => [get().title, horizon.value, item.side, item.station, item.depth, item.elevation])),
    'text/csv;charset=utf-8');
  }
  block.addEventListener('change', guarded(status, reset));
  reset();
  return panel('层界取样表', row(labelled('断块', block), labelled('层界', horizon),
    labelled('起始里程（m）', from), labelled('终止里程（m）', through), labelled('步长（m）', step)),
  row(button('计算表格', guarded(status, run)), button('恢复整块范围', guarded(status, reset)),
    button('导出取样 CSV', guarded(status, save))), meta, values, status);
}
