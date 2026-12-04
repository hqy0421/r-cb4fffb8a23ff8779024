import type { Section } from '../model/section.js';
import { faceReport } from '../topology/metrics.js';
import { csv, quantity } from './tables.js';

export type MatrixRow = {
  west: string;
  lengths: number[];
  sum: number;
};

export function contactMatrix(section: Section) {
  const unitKeys = section.units.map(unit => unit.id);
  const names = new Map(section.units.map(unit => [unit.id,unit.label]));
  const result = new Map(unitKeys.map(key => [key, new Map<string, number>()]));
  const totals = new Map(unitKeys.map(key => [key, 0]));
  for (const item of faceReport(section).pieces) {
    const row = result.get(item.west)!;
    row.set(item.east, (row.get(item.east) ?? 0) + item.length);
    totals.set(item.east, totals.get(item.east)! + item.length);
  }
  const cells: MatrixRow[] = unitKeys.map(key => {
    const row = result.get(key)!;
    const lengths = unitKeys.map(east => row.get(east) ?? 0);
    return { west: names.get(key)!, lengths, sum: lengths.reduce((a,b) => a+b,0) };
  });
  return { titles: unitKeys.map(item => names.get(item)!), cells, totals: unitKeys.map(item => totals.get(item)!) };
}

export function matrixCsv(section: Section): string {
  const matrix = contactMatrix(section);
  return csv(['西块 / 东块', ...matrix.titles, '合计'],
    [...matrix.cells.map(row => [row.west, ...row.lengths.map(value => quantity(value)), quantity(row.sum)]),
      ['合计', ...matrix.totals.map(value => quantity(value)), quantity(matrix.totals.reduce((a,b) => a + b,0))]]);
}
