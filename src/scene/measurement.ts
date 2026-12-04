import type { Point, Section } from '../model/section.js';
import { elevation } from '../model/inspection.js';

export type Measurement = {
  first: Point; last: Point; horizontal: number; vertical: number; length: number; angle: number;
  startElevation: number; endElevation: number; crossesFault: boolean;
};

export function measure(section: Section, first: Point, last: Point): Measurement {
  for (const point of [first, last]) {
    const start = section.stations.west[0];
    const end = section.stations.east.at(-1)!;
    if (!Number.isFinite(point.x) || !Number.isFinite(point.z) ||
        point.x < start || point.x > end || point.z < 0 || point.z > 160) {
      throw new Error('请选择当前剖面里程和深度范围内的测量点。');
    }
  }
  const horizontal = last.x - first.x;
  const vertical = first.z - last.z;
  const length = Math.hypot(horizontal, vertical);
  if (length === 0) throw new Error('测量起点和终点不能重合。');
  const angle = Math.atan2(vertical, Math.abs(horizontal)) * 180 / Math.PI;
  return { first, last, horizontal, vertical, length, angle, startElevation: elevation(section, first.z),
    endElevation: elevation(section, last.z),
    crossesFault: Math.min(first.x, last.x) < section.fault.station && Math.max(first.x, last.x) > section.fault.station };
}
