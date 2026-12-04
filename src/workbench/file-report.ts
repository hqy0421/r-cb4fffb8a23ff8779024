import { writeSvg } from '../release/package.js';
import { examine, summarizeFiles } from '../release/json-review.js';
import type { FileReview } from '../release/json-review.js';
import { csv, quantity } from '../release/tables.js';
import { button, choose, download, facts, guarded, input, labelled, message, node, panel, row, table } from './widgets.js';

type Check = { name: string; result: FileReview };

export function fileReportView(): HTMLElement {
  const chosen = input('', 'file');
  chosen.accept = '.json,application/json';
  chosen.multiple = true;
  const scope = choose([['', '全部文件'], ['loaded', '可读'], ['rejected', '拒绝']]);
  const listing = node('div');
  const stats = node('div');
  const detail = node('div');
  const status = message();
  let entries: Check[] = [];
  let sequence = 0;
  function summary(record: Check): void {
    if (record.result.kind === 'rejected') {
      detail.replaceChildren(node('h4', record.name), node('p', record.result.reason));
      return;
    }
    const { summary, document } = record.result;
    detail.replaceChildren(node('h4', summary.title), facts([
      ['文件', record.name], ['垂向错距 / 断层位置', summary.fault.throw + ' m / ' + summary.fault.station + ' m'],
      ['站点数', summary.stations.west + ' / ' + summary.stations.east],
      ['剖面里程', summary.extent.first + '–' + summary.extent.last],
      ['高程范围', quantity(summary.height.low) + '–' + quantity(summary.height.high)],
      ['总截面积', quantity(summary.area) + ' m²'], ['断层接触长度', quantity(summary.connectedDepth) + ' m'],
    ]), button('下载此文件的独立 SVG', () => download(record.name.replace(/\.json$/i, '') + '.svg',
      writeSvg(document), 'image/svg+xml')));
  }
  function recordCells(record: Check) {
    if (record.result.kind === 'rejected') return [record.name, '拒绝', '', '', '', record.result.reason];
    const { summary } = record.result;
    return [record.name, '可读', summary.title, summary.units, summary.contacts, ''];
  }
  function rows() {
    return scope.value ? entries.filter(item => item.result.kind === scope.value) : entries;
  }
  function render(): void {
    const totals = summarizeFiles(rows());
    stats.replaceChildren(facts([['可读', totals.verified], ['拒绝', totals.rejected],
      ['相同标题的组数', totals.repeatedTitles.length]]),
      ...totals.repeatedTitles.map(([key, names]) => node('p', key + ' · ' + names.join('、'), 'muted')));
    detail.replaceChildren(node('p', '请选择文件检查数据范围与可用状态。', 'muted'));
    listing.replaceChildren(table(['文件', '结果', '剖面标题', '层体', '接触段', '原因', '操作'],
      rows().map(item => [...recordCells(item), button('查看', () => summary(item))])));
  }
  chosen.addEventListener('change', guarded(status, async () => {
    const active = ++sequence;
    const files = Array.from(chosen.files ?? []);
    if (!files.length) return;
    if (files.length > 100) throw new Error('一次最多检查 100 份文件。');
    const results: Check[] = [];
    for (const file of files) {
      if (active !== sequence) return;
      const result = file.size > 6 * 1024 * 1024
        ? { kind: 'rejected' as const, reason: '文件超过 6 MiB。' }
        : examine(await file.text());
      results.push({ name: file.name, result });
    }
    if (active !== sequence) return;
    entries = results;
    render();
    chosen.value = '';
    status.textContent = '文件核对完成。';
  }));
  scope.addEventListener('change', render);
  render();
  return panel('快照文件检查', row(labelled('选择快照', chosen), labelled('结果筛选', scope),
    button('下载检查结果', () => download('snapshot-check.csv',
      csv(['文件', '结果', '剖面标题', '层体', '接触段', '原因'], rows().map(recordCells)), 'text/csv;charset=utf-8'))),
    stats, listing, detail, status);
}
