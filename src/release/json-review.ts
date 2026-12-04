import type { Document } from '../editor/session.js';
import { areaReport, faceReport } from '../topology/metrics.js';
import { elevationRange, planExtent } from '../model/inspection.js';
import { readSnapshot } from './package.js';

export type FileReview =
  | { document: Document; kind: 'loaded'; summary: ReturnType<typeof describeRelease> }
  | { kind: 'rejected'; reason: string };

export function describeRelease(project: Document) {
  const { section, exaggeration } = project;
  const extent = planExtent(section);
  const height = elevationRange(section);
  const areas = areaReport(section);
  const face = faceReport(section);
  return {
    title: section.title, exaggeration, extent, height, fault: { ...section.fault },
    horizons: section.horizons.length, units: section.units.length,
    stations: { west: section.stations.west.length, east: section.stations.east.length },
    area: areas.reduce((sum, item) => sum + item.area, 0),
    contacts: face.pieces.length, connectedDepth: face.total,
  };
}

export function examine(raw: string): FileReview {
  try {
    const document = readSnapshot(raw);
    return { kind: 'loaded', document, summary: describeRelease(document) };
  } catch (error) {
    return { kind: 'rejected', reason: error instanceof Error ? error.message : String(error) };
  }
}

export function summarizeFiles(files: Array<{ name: string; result: FileReview }>) {
  const verified = files.filter(item => item.result.kind === 'loaded');
  const rejected = files.filter(item => item.result.kind === 'rejected');
  const duplicates = new Map<string, string[]>();
  for (const file of verified) {
    if (file.result.kind !== 'loaded') continue;
    const title = file.result.summary.title;
    const names = duplicates.get(title) ?? [];
    names.push(file.name);
    duplicates.set(title, names);
  }
  return { verified: verified.length, rejected: rejected.length,
    repeatedTitles: [...duplicates].filter(([, names]) => names.length > 1) };
}
