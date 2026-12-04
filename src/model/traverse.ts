import { depthAt, elevation } from './inspection.js';
import type { Section, Side } from './section.js';

export type TraversePoint = { side: Side; station: number; depth: number; elevation: number };

export function stationSamples(start: number, finish: number, step: number): number[] {
  if (![start, finish, step].every(Number.isFinite) || start >= finish || step <= 0) {
    throw new Error('需要有效的起止里程和正采样步长。');
  }
  const count = Math.ceil((finish - start) / step);
  if (count > 2000) throw new Error('增大步长，使采样点数不超过 2001。');
  return [...Array.from({ length: count }, (_, index) => start + index * step), finish]
    .filter((item, index, points) => index === 0 || item > points[index - 1]);
}

export function traverse(section: Section, side: Side, horizon: string, start: number, finish: number, step: number): TraversePoint[] {
  const match = section.horizons.find(item => item.id === horizon);
  if (!match) throw new Error('请选择剖面中的层界。');
  return stationSamples(start, finish, step).map(station => {
    const depth = depthAt(section, match, side, station);
    return { side, station, depth, elevation: elevation(section, depth) };
  });
}

export function curveLength(path: TraversePoint[]): number {
  let total = 0;
  for (let index = 1; index < path.length; index += 1) {
    total += Math.hypot(path[index].station - path[index - 1].station, path[index].depth - path[index - 1].depth);
  }
  return total;
}
