import { contactMatrix, matrixCsv } from '../release/contact-matrix.js';
import { quantity } from '../release/tables.js';
import type { SectionSource } from './inspection.js';
import { button, download, facts, node, panel, row, table } from './widgets.js';

export function contactMatrixView(get: SectionSource): HTMLElement {
  const report = node('div');
  function show() {
    const section = get();
    const data = contactMatrix(section);
    const total = data.totals.reduce((first, second) => first + second, 0);
    const values = data.cells.map(unit => [unit.west, ...unit.lengths.map(value => quantity(value)), quantity(unit.sum)]);
    report.replaceChildren(facts([
      ['剖面', section.title], ['断层里程', section.fault.station + ' m'],
      ['接触总长', quantity(total) + ' m'],
      ['矩阵含义', '单元格是该西侧、东侧层体的正长度竖向接触之和'],
    ]), table(['西块 / 东块', ...data.titles, '行合计'],
      [...values, ['列合计', ...data.totals.map(value => quantity(value)), quantity(total)]]));
  }
  show();
  return panel('接触长度矩阵',
    row(button('重算接触矩阵', show), button('下载矩阵 CSV', () =>
      download('contact-matrix.csv', matrixCsv(get()), 'text/csv;charset=utf-8'))), report);
}
