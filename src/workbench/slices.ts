import { nearestStation } from '../model/inspection.js';
import { depths } from '../model/section.js';
import type { Side } from '../model/section.js';
import { csv, quantity } from '../release/tables.js';
import { compareStations, horizontalSamples, levelCrossings } from '../scene/cutpoints.js';
import type { Locate } from './analysis.js';
import type { SectionSource } from './inspection.js';
import { button, choose, download, facts, guarded, input, labelled, message, node, numeric, panel, row,
  sideChoices, sideNames, table } from './widgets.js';

export function sectionSliceView(get: SectionSource, locate: Locate): HTMLElement {
  const status = message();
  const from = input(String(get().stations.west[0]), 'number');
  const to = input(String(get().stations.west.at(-1)), 'number');
  const side = choose(sideChoices);
  const depth = input('40', 'number');
  const levelType = choose([['depth','按深度'], ['elevation','按高程']]);
  const result = node('div');
  const cross = node('div');
  const spans = node('div');
  const summary = node('div');
  const label = node('span', '深度（m）');
  const control = node('label', '', 'stack');
  control.append(label, depth);

  function calculate() {
    const section = get();
    const z = numeric(depth, label.textContent ?? '高程或深度');
    const local = levelType.value === 'depth' ? z : section.reference.elevation - z;
    if (local < depths.min || local > depths.max) throw new Error('该值不在剖面深度范围内。');
    return { section, local, absolute: section.reference.elevation - local,
      points: levelCrossings(section, local),
      parts: horizontalSamples(section, local, side.value as Side) };
  }

  function drawLevels(): void {
    const value = calculate();
    const coords = value.points;
    summary.replaceChildren(facts([['输入结果', quantity(value.local) + ' m 深度'],
      ['对应高程', quantity(value.absolute) + ' m'], ['层界交点或重合段', coords.length]]));
    const tableRows = coords.map(item => [
      sideNames[item.side], item.label, quantity(item.start), item.flat ? quantity(item.end) : '',
      item.flat ? '与水平线重合' : '相交或接触', button('查看最近控制站', () =>
        locate(item.side, nearestStation(get(), item.side, item.station), item.horizon)),
    ]);
    cross.replaceChildren(table(['断块', '层界', '交点或起始', '结束', '类型', '操作'], tableRows));
    spans.replaceChildren(node('h4', sideNames[side.value as Side] + ' · 层体横切'),
      table(['起始里程', '结束里程', '层体', '长度（m）'], value.parts.map(item => [
        quantity(item.start), quantity(item.end), item.label, quantity(item.end - item.start),
      ])));
  }

  function stationDifference() {
    const place = side.value as Side;
    const a = numeric(from, '首站里程'), b = numeric(to, '末站里程');
    const rows = compareStations(get(), place, a, b);
    result.replaceChildren(facts([['断块', sideNames[place]], ['实际间距', quantity(b - a) + ' m']]),
      table(['层界', '首站深度', '末站深度', '高差', '净坡角'], rows.map(item => [
        item.name, quantity(item.start), quantity(item.end), quantity(item.elevationDiff), quantity(item.inclination),
      ])));
  }

  function exportLevels() {
    const { local, absolute, points } = calculate();
    const fields = ['剖面深度', '高程', '断块', '层界', '起点', '止点', '重合段'];
    const rows = points.map(item => [local, absolute, item.side, item.label, item.start, item.end, item.flat]);
    download('level-crossings.csv', csv(fields, rows), 'text/csv;charset=utf-8');
  }

  side.addEventListener('change', guarded(status, () => {
    const axis = get().stations[side.value as Side];
    from.value = String(axis[0]);
    to.value = String(axis.at(-1));
    drawLevels();
    stationDifference();
  }));
  levelType.addEventListener('change', () => {
    label.textContent = levelType.value === 'depth' ? '深度（m）' : '高程（m）';
    depth.value = String(levelType.value === 'depth' ? 40 : get().reference.elevation - 40);
  });
  drawLevels();
  stationDifference();
  return panel('水平切线与站间高差', row(labelled('断块', side)),
    panel('水平切线', row(labelled('输入口径', levelType), control,
      button('计算交会', guarded(status, drawLevels)), button('下载交会结果', guarded(status, exportLevels))),
      summary, cross, spans),
    panel('站间净高差', row(labelled('首站里程', from), labelled('末站里程', to),
      button('比较站间高差', guarded(status, stationDifference))), result), status);
}
