import { elevationRange, nearestStation, planExtent, stationLog } from '../model/inspection.js';
import type { Section, Side } from '../model/section.js';
import { areaReport, faceReport, reviewWarnings, slopes } from '../topology/metrics.js';
import { csv, measureCsv, quantity, stationCsv } from '../release/tables.js';
import { button, choose, download, facts, guarded, input, labelled, message, node, numeric, panel, row, sideChoices, sideNames, table } from './widgets.js';

export type SectionSource = () => Section;

export function stationView(get: SectionSource, locate: (side: Side, station: number) => void): HTMLElement {
  const side = choose(sideChoices);
  const position = input(String(get().stations.west[0]), 'number');
  position.step = 'any';
  const output = node('div');
  const status = message();
  const depth = input('40', 'number');
  const layerAt = node('div');
  let selection: { side: Side; station: number; section: Section } | undefined;

  function read(): void {
    const section = get();
    const block = side.value as Side;
    const station = numeric(position, '里程');
    const log = stationLog(section, block, station);
    selection = { side: block, station, section };
    const horizons = table(['层界', '深度（m）', '高程（m）'], log.interfaces.map(item => [
      item.label, quantity(item.depth), quantity(item.elevation),
    ]));
    const units = table(['层体', '顶深（m）', '底深（m）', '厚度（m）'], log.units.map(item =>
      [item.label, quantity(item.from), quantity(item.to), quantity(item.thickness)]));
    const scale = facts([['里程', station], ['断块', sideNames[block]],
      ['取值方式', log.measured ? '实测站的编辑值' : '相邻控制站之间的线性插值']]);
    output.replaceChildren(scale, node('h4', '层界'), horizons, node('h4', '地层柱'), units);
    layerAt.replaceChildren();
  }

  function layerLookup(): void {
    read();
    const section = get();
    const z = numeric(depth, '查询深度');
    if (z < 0 || z > 160) throw new Error('查询深度须在 0–160 m 内。');
    const station = numeric(position, '里程');
    const log = stationLog(section, side.value as Side, station);
    const layer = log.units.find(item => z >= item.from && z < item.to);
    if (!layer) {
      layerAt.replaceChildren(node('p', '该深度在此处绘制的层域之外。'));
      return;
    }
    layerAt.replaceChildren(facts([
      ['定位里程', station + ' m'],
      ['查询深度', quantity(z) + ' m'],
      ['查询高程', quantity(section.reference.elevation - z) + ' m'],
      ['所在层体', layer.label],
      ['距上界', quantity(z - layer.from) + ' m'],
      ['距下界', quantity(layer.to - z) + ' m'],
    ]));
  }

  function chooseBoundary(): void {
    const section = get();
    const point = stationLog(section, side.value as Side, numeric(position, '里程'));
    const value = numeric(depth, '查询深度');
    const distance = (item: typeof point.interfaces[number]) => Math.abs(item.depth - value);
    const chosen = point.interfaces.reduce((prior, item) => distance(item) < distance(prior) ? item : prior);
    depth.value = String(chosen.depth);
    layerLookup();
    const note = node('p', '最接近的层界：' + chosen.label, 'muted');
    layerAt.append(note);
  }

  function reset(): void {
    const section = get();
    const block = side.value as Side;
    position.min = String(section.stations[block][0]);
    position.max = String(section.stations[block].at(-1));
    position.value = String(section.stations[block][0]);
    read();
  }

  side.addEventListener('change', guarded(status, reset));
  reset();
  return panel('站点地层记录',
    row(labelled('断块', side), labelled('里程（m）', position), button('读取地层', guarded(status, read)),
      button('定位最近控制站', guarded(status, () => {
        const block = side.value as Side;
        locate(block, nearestStation(get(), block, numeric(position, '里程')));
      }))),
    output, panel('按深度查层', row(labelled('深度（m）', depth),
      button('查找所在层体', guarded(status, layerLookup)),
      button('取最接近的层界深度', guarded(status, chooseBoundary))), layerAt),
    row(button('下载当前站 CSV', guarded(status, () => {
      read();
      if (!selection) throw new Error('请选择里程并读取地层。');
    download('station.csv', stationCsv(selection.section, selection.side, selection.station), 'text/csv;charset=utf-8');
    })), button('下载全部实测站 CSV', () => download('stations.csv', stationCsv(get()), 'text/csv;charset=utf-8'))), status);
}

const measureTypes: Array<[string, string]> = [['area', '截面积与层厚'], ['slope', '层界坡角'], ['contact', '断层接触长度']];

export function metricsView(get: SectionSource): HTMLElement {
  const type = choose(measureTypes);
  const block = choose([['', '全部断块'], ...sideChoices]);
  const output = node('div');
  const status = message();
  function show(): void {
    const section = get();
    const extent = planExtent(section);
    const range = elevationRange(section);
    const context = facts([['剖面', section.title], ['实距', quantity(extent.width) + ' m'],
      ['高程范围', quantity(range.low) + '–' + quantity(range.high) + ' m']]);
    const isBlock = (item: { side: Side }) => !block.value || item.side === block.value;
    block.disabled = type.value === 'contact';
    if (type.value === 'area') {
      const values = areaReport(section).filter(isBlock);
      const info = table(['断块', '层体', '截面积（m²）', '最薄（m）', '最厚（m）', '平均（m）'],
        values.map(item => [sideNames[item.side], item.label, quantity(item.area), quantity(item.minimum),
          quantity(item.maximum), quantity(item.average)]));
      output.replaceChildren(context, info);
    } else if (type.value === 'slope') {
      const values = slopes(section).filter(isBlock);
      const info = table(['断块', '层界', '起始里程', '终止里程', '高差（m）', '坡角（°）'],
        values.map(item => [sideNames[item.side], item.label, item.from, item.to, quantity(item.rise), quantity(item.inclination)]));
      output.replaceChildren(context, info);
    } else {
      const { pieces, shared, total } = faceReport(section);
      output.replaceChildren(context, facts([['合计接触', quantity(total) + ' m'], ['同层接触', quantity(shared) + ' m']]),
        table(['西块层体', '东块层体', '浅端', '深端', '长度（m）'],
          pieces.map(item => [item.westLabel, item.eastLabel, item.from, item.to, quantity(item.length)])));
    }
  }
  type.addEventListener('change', show);
  block.addEventListener('change', show);
  show();
  return panel('剖面统计', row(labelled('统计内容', type), labelled('断块', block), button('刷新统计', guarded(status, show))),
    output, button('下载完整统计 CSV', guarded(status, () => download(type.value + '.csv', measureCsv(get(), type.value), 'text/csv;charset=utf-8'))), status);
}

export function warningsView(get: SectionSource, locate: (side: Side, station: number) => void): HTMLElement {
  const thickness = input('15', 'number');
  const angle = input('10', 'number');
  const summary = node('div');
  const results = node('div', '', 'report-grid');
  const status = message();

  const calculate = () => reviewWarnings(get(), numeric(thickness, '提示层厚'), numeric(angle, '提示坡角'));
  function refresh(): void {
    const warnings = calculate();
    summary.replaceChildren(facts([['薄层提示', warnings.thin.length], ['坡角提示', warnings.steep.length]]));
    results.replaceChildren(panel('站点薄层', table(['断块', '里程', '层体', '厚度（m）', '位置'],
      warnings.thin.map(item => [sideNames[item.side], item.station, item.label, quantity(item.thickness),
        button('定位站点', () => locate(item.side, item.station))]))),
    panel('层界坡角', table(['断块', '层界', '起始', '终止', '坡角（°）', '位置'],
      warnings.steep.map(item => [sideNames[item.side], item.label, item.from, item.to, quantity(item.inclination),
        button('定位起点', () => locate(item.side, item.from))]))));
  }

  function exportReport(): void {
    const output = calculate();
    const values: Array<Array<string | number>> = [
      ...output.thin.map(item => ['薄层', sideNames[item.side], item.label, item.station, item.station,
        quantity(item.thickness), output.criteria.thickness, 'm']),
      ...output.steep.map(item => ['坡角', sideNames[item.side], item.label, item.from, item.to,
        quantity(item.inclination), output.criteria.angle, '°']),
    ];
    download('review-warnings.csv', csv(['提示', '断块', '对象', '起始里程', '终止里程', '读数', '阈值', '单位'], values),
      'text/csv;charset=utf-8');
  }
  refresh();
  return panel('解释提示', row(labelled('提示层厚（m）', thickness), labelled('提示坡角（°）', angle),
    button('查找薄层与陡段', guarded(status, refresh)), button('导出提示表', guarded(status, exportReport))),
    summary, results, status);
}
