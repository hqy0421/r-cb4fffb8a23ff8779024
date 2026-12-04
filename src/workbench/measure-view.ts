import { depthAt } from '../model/inspection.js';
import type { Point, Side } from '../model/section.js';
import { csv, quantity } from '../release/tables.js';
import { measure } from '../scene/measurement.js';
import type { Measurement } from '../scene/measurement.js';
import type { SectionSource } from './inspection.js';
import { button, choose, download, facts, guarded, input, labelled, message, node, numeric, panel, refill, row, sideChoices, sideNames, table } from './widgets.js';

export function measureView(get: SectionSource): HTMLElement {
  const section = get();
  const startX = input(String(section.stations.west[0]), 'number');
  const startZ = input('20', 'number');
  const endX = input(String(section.stations.east.at(-1)), 'number');
  const endZ = input('20', 'number');
  const first = { x: startX, z: startZ }, last = { x: endX, z: endZ };
  const output = node('div');
  const history = node('div');
  const status = message();
  const lines: Array<{ title: string; data: Measurement }> = [];
  const block = choose(sideChoices);
  const horizon = choose([]);
  const place = input(String(section.stations.west[0]), 'number');

  function coordinates(pair: { x: HTMLInputElement; z: HTMLInputElement }): Point {
    return { x: numeric(pair.x, '里程'), z: numeric(pair.z, '深度') };
  }
  function read(): Measurement {
    const result = measure(get(), coordinates(first), coordinates(last));
    output.replaceChildren(facts([['水平差', quantity(result.horizontal) + ' m'], ['终点高差', quantity(result.vertical) + ' m'],
      ['剖面直线长度', quantity(result.length) + ' m'], ['坡角', quantity(result.angle) + '°'],
      ['起点高程', quantity(result.startElevation) + ' m'], ['终点高程', quantity(result.endElevation) + ' m'],
      ['跨断层', result.crossesFault ? '是' : '否']]));
    return result;
  }
  function atLayer(target: typeof first): void {
    const section = get();
    const item = section.horizons.find(record => record.id === horizon.value);
    if (!item) throw new Error('请选择当前剖面的层界。');
    const x = numeric(place, '取样里程');
    const z = depthAt(section, item, block.value as Side, x);
    target.x.value = String(x);
    target.z.value = String(z);
    read();
  }
  function clear(): void {
    output.replaceChildren(node('p', '输入剖面坐标，或从层界取得端点。', 'muted'));
    refill(horizon, get().horizons.map(item => [item.id, item.label]));
  }
  function renderLog(): void {
    history.replaceChildren(table(['剖面', '起点（里程 / 深度）', '终点（里程 / 深度）', '长度（m）', '高差（m）', '跨断层'],
      lines.map(({ title, data }) => [title, data.first.x + ' / ' + quantity(data.first.z),
        data.last.x + ' / ' + quantity(data.last.z), quantity(data.length), quantity(data.vertical), data.crossesFault ? '是' : '否'])));
  }
  function exportLog(): void {
    if (!lines.length) throw new Error('请先记录一条量测。');
    const columns = ['剖面', '起点里程', '起点深度', '终点里程', '终点深度', '水平差', '高差', '长度', '坡角', '跨断层'];
    const values = lines.map(({ title, data }) => [title, data.first.x, data.first.z, data.last.x, data.last.z,
      data.horizontal, data.vertical, data.length, data.angle, data.crossesFault]);
    download('section-measurements.csv', csv(columns, values), 'text/csv;charset=utf-8');
  }
  clear();
  renderLog();
  block.addEventListener('change', () => { place.value = String(get().stations[block.value as Side][0]); });
  return panel('剖面量测', row(labelled('起点里程（m）', first.x), labelled('起点深度（m）', first.z),
    labelled('终点里程（m）', last.x), labelled('终点深度（m）', last.z)),
    panel('从层界取点', row(labelled('断块', block), labelled('层界', horizon), labelled('里程（m）', place),
      button('设为起点', guarded(status, () => atLayer(first))), button('设为终点', guarded(status, () => atLayer(last))))),
    row(button('量测', guarded(status, () => { read(); })), button('记录此次量测', guarded(status, () => {
      lines.push({ title: get().title, data: read() });
      renderLog();
    })), button('下载量测记录', guarded(status, exportLog))), output, history, status);
}
