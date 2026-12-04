import { stationDirectory } from '../model/inspection.js';
import { sides } from '../model/section.js';
import type { Section, Side } from '../model/section.js';
import { contacts } from './contacts.js';

export type UnitMeasure = {
  unit: string;
  label: string;
  side: Side;
  area: number;
  span: number;
  minimum: number;
  maximum: number;
  average: number;
};

export function areaReport(section: Section): UnitMeasure[] {
  return sides.flatMap(side => {
    const axis = section.stations[side];
    const span = axis.at(-1)! - axis[0];
    return section.units.map((unit, index) => {
      const top = section.horizons[index].depth[side];
      const bottom = section.horizons[index + 1].depth[side];
      const thickness = top.map((depth, index) => bottom[index] - depth);
      let area = 0;
      for (let at = 0; at < axis.length - 1; at += 1) {
        area += (axis[at + 1] - axis[at]) * (thickness[at] + thickness[at + 1]) / 2;
      }
      return { unit: unit.id, label: unit.label, side, area, span,
        minimum: Math.min(...thickness), maximum: Math.max(...thickness), average: area / span };
    });
  });
}

export function faceReport(section: Section) {
  const names = new Map(section.units.map(unit => [unit.id, unit.label]));
  const pieces = contacts(section).map(row => ({
    ...row, westLabel: names.get(row.west) ?? row.west, eastLabel: names.get(row.east) ?? row.east,
    length: row.to - row.from, sameUnit: row.west === row.east,
  }));
  let shared = 0;
  for (const piece of pieces) if (piece.sameUnit) shared += piece.length;
  return { pieces, total: pieces.reduce((total, item) => total + item.length, 0), shared };
}

export function slopes(section: Section) {
  const out = [];
  for (const side of sides) {
    const axis = section.stations[side];
    for (const horizon of section.horizons) {
      const depth = horizon.depth[side];
      for (let i = 0; i + 1 < axis.length; i += 1) {
        const run = axis[i + 1] - axis[i];
        const rise = depth[i] - depth[i + 1];
        out.push({ horizon: horizon.id, label: horizon.label, side, from: axis[i],
          to: axis[i + 1], run, rise, inclination: Math.atan2(rise, run) * 180 / Math.PI });
      }
    }
  }
  return out;
}

export function reviewWarnings(section: Section, thickness: number, angle: number) {
  if (!Number.isFinite(thickness) || thickness < 0 || thickness > 160 ||
      !Number.isFinite(angle) || angle < 0 || angle > 90) {
    throw new Error('请输入 0–160 m 的标注层厚和 0–90° 的坡角。');
  }
  const thin = stationDirectory(section).flatMap(station => station.units
    .filter(unit => unit.thickness < thickness)
    .map(unit => ({ side: station.side, station: station.station, unit: unit.id, label: unit.label,
      thickness: unit.thickness, depth: unit.from })));
  const steep = slopes(section).filter(item => Math.abs(item.inclination) > angle);
  return { thin, steep, criteria: { thickness, angle } };
}
