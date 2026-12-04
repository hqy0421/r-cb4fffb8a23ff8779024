import { blockAt, depthAt } from '../model/inspection.js';
import type { Section, Side } from '../model/section.js';

export type IntervalMeasure = {
  id: string;
  label: string;
  side: Side;
  start: number;
  end: number;
  lower: number;
  upper: number;
  area: number;
  minimum: number;
  maximum: number;
  sampleCount: number;
};

export function intervalArea(section: Section, side: Side, start: number, end: number): IntervalMeasure[] {
  if (start >= end) throw new Error('请使用有正长度的里程范围。');
  blockAt(section, side, start);
  blockAt(section, side, end);
  const offsets = [start, ...section.stations[side].filter(item => item > start && item < end), end];
  const depths = section.horizons.map(horizon => offsets.map(station => depthAt(section, horizon, side, station)));
  return section.units.map((unit, index) => {
    const top = depths[index];
    const bottom = depths[index + 1];
    let area = 0, minimum = Infinity, maximum = -Infinity;
    let lower = Infinity, upper = -Infinity;
    let last = 0;
    for (const [point, station] of offsets.entries()) {
      const thickness = bottom[point] - top[point];
      minimum = Math.min(minimum, thickness);
      maximum = Math.max(maximum, thickness);
      lower = Math.min(lower, top[point]);
      upper = Math.max(upper, bottom[point]);
      if (point) area += (station - offsets[point - 1]) * (last + thickness) / 2;
      last = thickness;
    }
    return { id: unit.id, label: unit.label, side, start, end, lower, upper, area, minimum, maximum,
      sampleCount: offsets.length };
  });
}

export function distribution(rows: IntervalMeasure[]) {
  if (!rows.length) return [];
  const whole = rows.reduce((sum, item) => sum + item.area, 0);
  return rows.map(row => ({ id: row.id, label: row.label, area: row.area, ratio: whole ? row.area / whole : 0 }));
}
