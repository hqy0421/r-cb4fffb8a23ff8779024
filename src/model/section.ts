export type Side = 'west' | 'east';
export type Pair<T> = Record<Side, T>;
export type Horizon = { id: string; label: string; depth: Pair<number[]> };
export type Unit = { id: string; label: string; color: string };
export type Reference = { station: number; elevation: number };
export type Section = {
  title: string;
  reference: Reference;
  stations: Pair<number[]>;
  fault: { station: number; throw: number };
  horizons: Horizon[];
  units: Unit[];
};
export type Control = { horizon: string; side: Side; index: number };
export type Point = { x: number; z: number };

export const sides: readonly Side[] = ['west', 'east'];
export const depths = { min: 0, max: 160, thickness: 3 };

export function faultIndex(section: Section, side: Side): number {
  return side === 'west' ? section.stations.west.length - 1 : 0;
}

export function controlPoint(section: Section, control: Control): Point | undefined {
  const horizon = section.horizons.find(item => item.id === control.horizon);
  const x = section.stations[control.side][control.index];
  const z = horizon?.depth[control.side][control.index];
  if (x === undefined || z === undefined) return undefined;
  return { x, z };
}

export function controls(section: Section): Control[] {
  return section.horizons.flatMap(horizon => sides.flatMap(side =>
    section.stations[side].map((_, index) => ({ horizon: horizon.id, side, index }))));
}

export function syntheticSection(): Section {
  return {
    title: '北岬合成剖面',
    reference: { station: 1040, elevation: 230 },
    stations: { west: [960, 1000, 1040, 1090], east: [1090, 1140, 1200, 1250] },
    fault: { station: 1090, throw: 18 },
    horizons: [
      { id: 'surface', label: '剖面上界', depth: { west: [14, 14, 17, 16], east: [34, 25, 21, 19] } },
      { id: 'tuff-base', label: '凝灰岩底界', depth: { west: [42, 46, 52, 54], east: [72, 68, 64, 62] } },
      { id: 'sand-base', label: '砂岩底界', depth: { west: [84, 88, 88, 91], east: [109, 108, 101, 99] } },
      { id: 'datum-base', label: '剖面下界', depth: { west: [118, 120, 126, 126], east: [144, 142, 141, 136] } },
    ],
    units: [
      { id: 'tuff', label: '凝灰岩', color: '#ddad73' },
      { id: 'sand', label: '砂岩', color: '#98bfb2' },
      { id: 'shale', label: '页岩', color: '#a6afca' },
    ],
  };
}
