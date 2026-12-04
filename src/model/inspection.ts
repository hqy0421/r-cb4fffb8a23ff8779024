import { sides } from './section.js';
import type { Horizon, Section, Side } from './section.js';

export type StationLog = {
  side: Side;
  station: number;
  interfaces: Array<{ id: string; label: string; depth: number; elevation: number }>;
  units: Array<{ id: string; label: string; color: string; from: number; to: number; thickness: number }>;
  measured: boolean;
};

export function blockAt(section: Section, side: Side, station: number): number {
  const stations = section.stations[side];
  if (!Number.isFinite(station) || station < stations[0] || station > stations.at(-1)!) {
    throw new Error('里程不在所选断块内。');
  }
  let low = 0;
  let high = stations.length - 1;
  while (low + 1 < high) {
    const probe = (low + high) >> 1;
    if (stations[probe] <= station) low = probe;
    else high = probe;
  }
  return low;
}

export function depthAt(section: Section, horizon: Horizon, side: Side, station: number): number {
  const at = blockAt(section, side, station);
  const positions = section.stations[side];
  const [left, right] = positions.slice(at, at + 2);
  const [from, to] = horizon.depth[side].slice(at, at + 2);
  return from + (to - from) * ((station - left) / (right - left));
}

export function elevation(section: Section, depth: number): number {
  return section.reference.elevation - depth;
}

export function stationLog(section: Section, side: Side, station: number): StationLog {
  const interfaces = section.horizons.map(horizon => {
    const depth = depthAt(section, horizon, side, station);
    return { id: horizon.id, label: horizon.label, depth, elevation: elevation(section, depth) };
  });
  const units = section.units.map((unit, index) => {
    const from = interfaces[index].depth;
    const to = interfaces[index + 1].depth;
    return { ...unit, from, to, thickness: to - from };
  });
  return { side, station, interfaces, units, measured: section.stations[side].includes(station) };
}

export function planExtent(section: Section): { first: number; last: number; width: number } {
  const first = section.stations.west[0];
  const last = section.stations.east.at(-1)!;
  return { first, last, width: last - first };
}

export function stationDirectory(section: Section): StationLog[] {
  return sides.flatMap(side => section.stations[side].map(station => stationLog(section, side, station)));
}

export function nearestStation(section: Section, side: Side, station: number): number {
  const positions = section.stations[side];
  return positions.reduce((best, point) => Math.abs(point - station) < Math.abs(best - station) ? point : best);
}

export function elevationRange(section: Section): { low: number; high: number } {
  let low = Infinity;
  let high = -Infinity;
  for (const horizon of section.horizons) {
    for (const side of sides) {
      for (const depth of horizon.depth[side]) {
        const z = elevation(section, depth);
        low = Math.min(low, z);
        high = Math.max(high, z);
      }
    }
  }
  return { low, high };
}
