import { nearestStation } from '../model/inspection.js';
import { readSurvey } from '../release/survey-reader.js';
import type { Sample } from '../release/survey-reader.js';
import { csv, quantity } from '../release/tables.js';
import { compareSurvey, sampleSummary } from '../topology/survey-checks.js';
import type { SurveyResult } from '../topology/survey-checks.js';
import type { Locate } from './analysis.js';
import type { SectionSource } from './inspection.js';
import { button, choose, download, facts, guarded, input, labelled, message, node, panel, row, sideChoices, sideNames, table } from './widgets.js';

export function surveyView(get: SectionSource, locate: Locate): HTMLElement {
  const inputFile = input('', 'file');
  inputFile.accept = '.csv,text/csv';
  const output = node('div');
  const status = message();
  const explanation = node('div');
  const filter = choose([['', '全部结果'], ['超出误差', '超出误差'], ['在误差内', '在误差内'],
    ['层界不在剖面', '层界不在剖面'], ['里程不在断块', '里程不在断块']]);
  const side = choose([['', '全部断块'], ...sideChoices]);
  const search = input('', 'search');
  const pageSize = 100;
  let offset = 0;
  let loaded = '';
  let samples: Sample[] = [];
  let frame = 0;

  function values(item: SurveyResult) {
    return [item.id, sideNames[item.side], item.station, item.label, item.method,
      quantity(item.elevation), item.projected === undefined ? '—' : quantity(item.projected),
      item.residual === undefined ? '—' : quantity(item.residual), item.uncertainty, item.state];
  }
  function records() {
    const current = compareSurvey(get(), samples);
    const query = search.value.toLowerCase().trim();
    return current.filter(item => (!side.value || side.value === item.side) &&
      (!filter.value || filter.value === item.state) &&
      [item.id, item.horizon, item.label, item.method].join(' ').toLowerCase().includes(query));
  }
  function detail(item: SurveyResult): void {
    explanation.replaceChildren(facts([['测点', item.id], ['来源', item.method], ['状态', item.state],
      ['原始高程', item.elevation + ' m'], ['记录不确定度', item.uncertainty + ' m'],
      ['计算口径', '各断块的控制站之间以实际里程线性插值']]));
  }
  function draw(): void {
    const results = records();
    const total = sampleSummary(results);
    const statistics = facts([['载入文件', loaded || '暂无'], ['当前筛选', total.total], ['超出误差', total.outside],
      ['缺少可比位置', total.unmatched], ['残差 RMS', total.rms === undefined ? '—' : quantity(total.rms) + ' m'],
      ['残差最大测点', total.highest?.id || '—']]);
    const list = results.slice(offset, offset + pageSize);
    const tool = (label: string, change: number, disabled: boolean) => {
      const control = button(label, () => { offset += change; draw(); });
      control.disabled = disabled;
      return control;
    };
    const rows = list.map(item => [...values(item), row(button('查看', () => detail(item)),
      button('定位', guarded(status, () => {
        if (item.projected === undefined) throw new Error(item.state);
        locate(item.side, nearestStation(get(), item.side, item.station), item.horizon);
      })))]);
    output.replaceChildren(statistics,
      table(['测点', '断块', '里程', '层界', '实测来源', '实测高程', '剖面高程', '残差', '误差', '结果', '查看'], rows),
      row(tool('上页', -pageSize, offset === 0),
        node('span', total.total ? offset + 1 + '–' + (offset + list.length) + ' / ' + total.total : '0 条'),
        tool('下页', pageSize, offset + pageSize >= total.total)));
    explanation.replaceChildren();
  }

  function reset(): void { offset = 0; draw(); }

  function template(): void {
    const section = get();
    const edge = section.stations.west[0];
    const line = section.horizons[0];
    const record = [ ['sample-01', edge, 'west', line.id, section.reference.elevation - line.depth.west[0], 1, '测站复核'] ];
    download('survey-template.csv', csv(['id', 'station', 'side', 'horizon', 'elevation', 'uncertainty', 'method'], record),
      'text/csv;charset=utf-8');
  }

  function save(): void {
    if (!samples.length) throw new Error('先载入现场测量表。');
    const headers = ['测点', '断块', '里程', '层界', '实测来源', '实测高程', '剖面高程', '残差', '误差', '结果'];
    download('survey-comparison.csv', csv(headers, records().map(values)), 'text/csv;charset=utf-8');
  }

  inputFile.addEventListener('change', guarded(status, async () => {
    const id = ++frame;
    const file = inputFile.files?.[0];
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) throw new Error('请选择不超过 3 MiB 的测量表。');
    const read = readSurvey(await file.text());
    if (id !== frame) return;
    samples = read;
    loaded = file.name;
    inputFile.value = '';
    reset();
    status.textContent = '已载入 ' + read.length + ' 个外部测点。';
  }));
  for (const item of [side, filter]) item.addEventListener('change', reset);
  search.addEventListener('input', reset);
  draw();
  return panel('现场高程核对', row(labelled('现场测量 CSV', inputFile), button('下载采集模板', template),
      button('清空载入的测量', () => { frame += 1; samples = []; loaded = ''; reset(); })),
    row(labelled('断块', side), labelled('筛选结果', filter), labelled('查找测点', search),
      button('按当前剖面重算', reset), button('下载核对表', guarded(status, save))), output, explanation, status);
}
