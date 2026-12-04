import type { Section, Side } from '../model/section.js';
import { sides } from '../model/section.js';
import { elevation } from '../model/inspection.js';
import { slopes } from '../topology/metrics.js';

export type Curve = {
  side: Side;
  id: string;
  label: string;
  color: string;
  points: Array<{ station: number; z: number; elevation: number }>;
};

const stroke = ['#284b73', '#a6532f', '#347951', '#765a92', '#825829', '#494c58'];

export function chartCurves(section: Section, ids: string[], side?: Side): Curve[] {
  const chosen = new Set(ids);
  return (side ? [side] : sides).flatMap(block =>
    section.horizons.flatMap((line, index) => !chosen.has(line.id) ? [] : [{
      side: block, id: line.id, label: line.label, color: stroke[index % stroke.length],
      points: section.stations[block].map((station, point) => ({
        station, z: line.depth[block][point], elevation: elevation(section, line.depth[block][point]),
      })),
    }]));
}

export function slopeSummary(section: Section, curve: Curve) {
  const entries = slopes(section).filter(item => item.side === curve.side && item.horizon === curve.id);
  const first = curve.points[0], end = curve.points.at(-1)!;
  const max = entries.reduce((best, value) => Math.abs(value.inclination) > Math.abs(best.inclination) ? value : best);
  let length = 0;
  let ascent = 0;
  let descent = 0;
  for (const item of entries) {
    length += Math.hypot(item.rise, item.run);
    if (item.rise > 0) ascent += item.rise;
    else descent -= item.rise;
  }
  return {
    start: first.station, end: end.station, span: end.station - first.station,
    length, ascent, descent, maximumInclination: max.inclination,
    maximumFrom: max.from, maximumTo: max.to,
  };
}
