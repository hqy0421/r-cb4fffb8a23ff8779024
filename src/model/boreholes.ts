import { stationLog } from './inspection.js';
import type { Section, Side } from './section.js';

export type Bed = { from: number; to: number; observed: string };
export type Borehole = { id: string; title: string; station: number; side: Side; collar: number; beds: Bed[] };

const essential = (value: unknown, name: string, length: number) => {
  if (typeof value !== 'string' || !value.trim() || value.length > length) {
    throw new Error('请填写' + name + '，最多 ' + length + ' 字。');
  }
  return value.trim();
};

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function borehole(value: unknown): Borehole {
  if (typeof value !== 'object' || !value) throw new Error('钻孔记录须为对象。');
  const row = value as Record<string, unknown>;
  if (row.side !== 'west' && row.side !== 'east') throw new Error('请选择钻孔所在的断块。');
  if (!isFiniteNumber(row.station) || !isFiniteNumber(row.collar)) throw new Error('孔口里程和高程须是有限数值。');
  if (!Array.isArray(row.beds) || row.beds.length < 1 || row.beds.length > 120) {
    throw new Error('每个钻孔须有 1–120 条分层记录。');
  }
  const beds = row.beds.map((entry: Bed) => {
    if (!entry || !isFiniteNumber(entry.from) || !isFiniteNumber(entry.to) ||
        entry.from < 0 || entry.to <= entry.from || entry.to > 500) {
      throw new Error('每个观测层的孔深须递增且在 0–500 m 内。');
    }
    return { from: entry.from, to: entry.to, observed: essential(entry.observed, '观测层体', 60) };
  });
  beds.sort((left, right) => left.from - right.from);
  for (const [index, bed] of beds.entries()) {
    if (index > 0 && beds[index - 1].to > bed.from) throw new Error('钻孔观测层不能相互重叠。');
  }
  return { id: essential(row.id, '孔号', 48), title: essential(row.title, '钻孔说明', 140),
    station: row.station, side: row.side, collar: row.collar, beds };
}

export function readBoreholes(raw: string): Borehole[] {
  const value = JSON.parse(raw);
  if (!value || value.format !== 'stratasketch/boreholes/1' || !Array.isArray(value.boreholes) ||
      value.boreholes.length > 1000) {
    throw new Error('钻孔记录文件版本不符或记录过多。');
  }
  const holes = value.boreholes.map(borehole) as Borehole[];
  if (new Set(holes.map(item => item.id)).size !== holes.length) throw new Error('钻孔编号重复。');
  return holes;
}

export function writeBoreholes(holes: Borehole[]): string {
  return JSON.stringify({ format: 'stratasketch/boreholes/1', boreholes: holes }, null, 2) + '\n';
}

export function bedLines(raw: string): Bed[] {
  return raw.split(/\r?\n/).filter(line => line.trim()).map((line, index) => {
    const words = line.trim().split(/\s*\|\s*/);
    if (words.length !== 3 || !words[0] || !words[1]) {
      throw new Error('第 ' + (index + 1) + ' 行须写为：起深 | 止深 | 层体名。');
    }
    return { from: Number(words[0]), to: Number(words[1]), observed: words[2] };
  });
}

export function alignBorehole(section: Section, hole: Borehole) {
  const log = stationLog(section, hole.side, hole.station);
  const offset = section.reference.elevation - hole.collar;
  const candidates = hole.beds.map(bed => {
    const first = bed.from + offset;
    const last = bed.to + offset;
    const match = log.units.flatMap(unit => {
      const start = Math.max(first, unit.from);
      const stop = Math.min(last, unit.to);
      return stop > start ? [{ unit: unit.id, label: unit.label, from: start, to: stop,
        thickness: stop - start, color: unit.color }] : [];
    });
    const intersected = match.reduce((sum, item) => sum + item.thickness, 0);
    return { ...bed, sectionFrom: first, sectionTo: last, units: match,
      uncovered: Math.max(0, bed.to - bed.from - intersected) };
  });
  return { log, offset, candidates, borehole: hole };
}
