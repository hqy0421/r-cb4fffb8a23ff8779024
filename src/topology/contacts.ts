import { depths, faultIndex, sides } from '../model/section.js';
import type { Section } from '../model/section.js';

export type Contact = { west: string; east: string; from: number; to: number };

export function topologyIssue(section: Section): string | undefined {
  const { fault, stations, horizons, units, reference } = section;
  if (![fault.station, fault.throw, reference.station, reference.elevation].every(Number.isFinite)) {
    return '断层和测绘基准必须是有限数值。';
  }
  if (!horizons.length || horizons.length < 2 || units.length !== horizons.length - 1) {
    return '每对相邻层界必须对应一个层体。';
  }
  if ([horizons, units].some(items => new Set(items.map(item => item.id)).size !== items.length)) {
    return '层界和层体的编号各自必须唯一。';
  }
  for (const side of sides) {
    const xs = stations[side];
    if (xs.length < 2 || xs[faultIndex(section, side)] !== fault.station ||
        xs.some((x, index) => !Number.isFinite(x) || (index > 0 && x <= xs[index - 1]))) {
      return '两侧站点须递增，且内侧端点须在断层里程上。';
    }
    for (let h = 0; h < horizons.length; h += 1) {
      const row = horizons[h].depth[side];
      if (row.length !== xs.length || row.some(z => !Number.isFinite(z) || z < depths.min || z > depths.max)) {
        return '每个站点须有一个在剖面深度范围内的控制点。';
      }
      const above = horizons[h - 1]?.depth[side];
      if (above && row.some((z, index) => z - above[index] < depths.thickness)) {
        return '该位置会使层界相交或使地层厚度低于 3 米。';
      }
    }
  }
  for (const horizon of horizons) {
    const west = horizon.depth.west[faultIndex(section, 'west')];
    const east = horizon.depth.east[faultIndex(section, 'east')];
    if (Math.abs((east - west) - fault.throw) > 1e-8) return '同一层界的断层端点必须符合错距。';
  }
}

export function contacts(section: Section): Contact[] {
  const { horizons, units } = section;
  const west = faultIndex(section, 'west');
  const east = faultIndex(section, 'east');
  const result: Contact[] = [];
  let i = 0;
  let j = 0;
  while (i < units.length && j < units.length) {
    const from = Math.max(horizons[i].depth.west[west], horizons[j].depth.east[east]);
    const westEnd = horizons[i + 1].depth.west[west];
    const eastEnd = horizons[j + 1].depth.east[east];
    const to = Math.min(westEnd, eastEnd);
    if (to > from) result.push({ west: units[i].id, east: units[j].id, from, to });
    if (westEnd <= eastEnd) i += 1;
    if (eastEnd <= westEnd) j += 1;
  }
  return result;
}
