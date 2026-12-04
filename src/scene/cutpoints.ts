import { depthAt, elevation, stationLog } from '../model/inspection.js';
import type { Section, Side } from '../model/section.js';
import { sides } from '../model/section.js';

export type CutPoint = {
  side: Side;
  station: number;
  horizon: string;
  label: string;
  start: number;
  end: number;
  flat: boolean;
};

export function levelCrossings(section: Section, z: number): CutPoint[] {
  if (!Number.isFinite(z) || z < 0 || z > 160) throw new Error('剖面深度须在 0–160 m 内。');
  const found = [];
  for (const side of sides) {
    const axis = section.stations[side];
    for (const horizon of section.horizons) {
      const values = horizon.depth[side];
      const locations: CutPoint[] = [];
      const line = { side, horizon: horizon.id, label: horizon.label };
      for (let index = 0; index + 1 < axis.length; index += 1) {
        const start = axis[index], end = axis[index + 1];
        const first = values[index], next = values[index + 1];
        if (first === z && next === z) {
          const last = locations.at(-1);
          if (last?.end === start) {
            if (last.flat) last.end = end;
            else locations.pop();
          }
          if (!(last?.flat && last?.end === end)) locations.push({ ...line, flat: true, station: start, start, end });
        } else if ((first <= z && z <= next) || (next <= z && z <= first)) {
          const point = start + (end - start) * (z - first) / (next - first);
          if (locations.at(-1)?.end !== point) {
            locations.push({ ...line, flat: false, station: point, start: point, end: point });
          }
        }
      }
      found.push(...locations);
    }
  }
  return found;
}

export function horizontalSamples(section: Section, depth: number, side: Side) {
  const limits = section.stations[side];
  const marks = levelCrossings(section, depth).filter(item => item.side === side);
  const points = [...new Set([limits[0], limits.at(-1)!, ...marks.flatMap(item => [item.start, item.end])])]
    .sort((a, b) => a - b);
  const parts = [];
  for (let index = 0; index + 1 < points.length; index += 1) {
    const start = points[index], end = points[index + 1];
    const log = stationLog(section, side, (start + end) / 2);
    const unit = log.units.find(item => depth >= item.from && depth < item.to);
    parts.push({ start, end, unit: unit?.id ?? '', label: unit?.label ?? '剖面外', color: unit?.color ?? '#ffffff',
      elevation: elevation(section, depth) });
  }
  return parts;
}

export function compareStations(section: Section, side: Side, first: number, end: number) {
  if (end <= first) throw new Error('末站里程应在首站之后。');
  return section.horizons.map(horizon => {
    const startZ = depthAt(section, horizon, side, first);
    const endZ = depthAt(section, horizon, side, end);
    return { name: horizon.label, start: startZ, end: endZ, elevationDiff: startZ - endZ,
      inclination: Math.atan2(startZ - endZ, end - first) * 180 / Math.PI };
  });
}
