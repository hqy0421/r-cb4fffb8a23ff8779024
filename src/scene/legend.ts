import type { Section, Side } from '../model/section.js';
import { depths } from '../model/section.js';
import { elevationRange, planExtent, stationDirectory } from '../model/inspection.js';
import { areaReport, faceReport } from '../topology/metrics.js';

export type LegendRow = {
  name: string;
  id: string;
  color: string;
  area: number;
  minimum: number;
  maximum: number;
  twoBlock: [number, number];
};

export function layerLegend(section: Section): LegendRow[] {
  const totals = areaReport(section);
  return section.units.map(unit => {
    const west = totals.find(row => row.unit === unit.id && row.side === 'west')!;
    const east = totals.find(row => row.unit === unit.id && row.side === 'east')!;
    return {
      name: unit.label,
      id: unit.id,
      color: unit.color,
      area: west.area + east.area,
      minimum: Math.min(west.minimum, east.minimum),
      maximum: Math.max(west.maximum, east.maximum),
      twoBlock: [west.area, east.area],
    };
  });
}

export function locality(section: Section) {
  const plot = planExtent(section);
  const { low, high } = elevationRange(section);
  const face = faceReport(section);
  const stations = stationDirectory(section);
  const deepest = stations.reduce<{ side: Side; station: number; depth: number } | undefined>((prior, point) => {
    const depth = point.interfaces.at(-1)!.depth;
    return !prior || depth > prior.depth ? { side: point.side, station: point.station, depth } : prior;
  }, undefined);
  return {
    plot,
    elevations: { low, high, reference: section.reference.elevation },
    drawing: { depthMin: depths.min, depthMax: depths.max, symbols: section.horizons.length },
    face: { offset: section.fault.throw, length: face.total, matching: face.shared, station: section.fault.station },
    deepest,
  };
}
