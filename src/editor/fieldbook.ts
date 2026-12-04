import { controlPoint } from '../model/section.js';
import type { Section, Side } from '../model/section.js';

export const noteKinds = ['实测依据', '待复核', '解释意见', '出图记录'] as const;
export type NoteKind = typeof noteKinds[number];
export type FieldNote = {
  id: string;
  title: string;
  author: string;
  text: string;
  category: NoteKind;
  horizon: string;
  side: Side;
  station: number;
  depth: number;
  created: string;
  updated: string;
};

export type NoteInput = Pick<FieldNote, 'title' | 'author' | 'text' | 'category' | 'horizon' | 'side' | 'station'>;
export type NoteView = FieldNote & { state: string; currentDepth?: number };

function field(raw: unknown, label: string, size: number): string {
  if (typeof raw !== 'string' || raw.trim() === '' || raw.length > size) {
    throw new Error(label + '须为 1–' + size + ' 字。');
  }
  return raw.trim();
}

function point(section: Section, note: Pick<FieldNote, 'side' | 'horizon' | 'station'>) {
  if (note.side !== 'east' && note.side !== 'west') return undefined;
  const index = section.stations[note.side].indexOf(note.station);
  return index === -1 ? undefined : controlPoint(section, { horizon: note.horizon, side: note.side, index });
}

export function newNote(section: Section, input: NoteInput, previous?: FieldNote): FieldNote {
  const title = field(input.title, '主题', 120);
  const author = field(input.author, '记录人', 80);
  const text = field(input.text, '说明', 2200);
  if (!noteKinds.includes(input.category)) throw new Error('请选择标注类别。');
  const stamp = new Date().toISOString();
  const current = {
    id: previous?.id ?? crypto.randomUUID(), title, author, text, category: input.category,
    created: previous?.created ?? stamp, updated: stamp,
  };
  if (previous) return { ...previous, ...current };
  const target = point(section, input);
  if (!target) throw new Error('请选择剖面中实际存在的层界和控制站。');
  return { ...current, horizon: input.horizon, side: input.side, station: target.x, depth: target.z };
}

export function notesFor(section: Section, notes: FieldNote[], query = '', category = ''): NoteView[] {
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return notes.flatMap(note => {
    if (category && note.category !== category) return [];
    const haystack = [note.title, note.author, note.text, note.horizon, note.station].join(' ').toLocaleLowerCase();
    if (!words.every(word => haystack.includes(word))) return [];
    const current = point(section, note);
    const state = !current ? '位置缺失' : current.z === note.depth ? '位置与深度一致' : '深度已改动';
    return [{ ...note, state, currentDepth: current?.z }];
  }).sort((left, right) => right.updated.localeCompare(left.updated) || left.station - right.station);
}

export function parseNotes(raw: string): FieldNote[] {
  const data = JSON.parse(raw);
  if (!data || data.format !== 'stratasketch-field-notes/1' || !Array.isArray(data.records) || data.records.length > 2000) {
    throw new Error('地质记录文件版本或条目数无效。');
  }
  const ids = new Set();
  return data.records.map((value: FieldNote) => {
    if (!value || typeof value !== 'object' || !/^[0-9a-z-]{8,64}$/i.test(value.id) || ids.has(value.id) ||
        !noteKinds.includes(value.category) || !['west', 'east'].includes(value.side) ||
        !Number.isFinite(value.station) || !Number.isFinite(value.depth) ||
        !Number.isFinite(Date.parse(value.created)) || !Number.isFinite(Date.parse(value.updated))) {
      throw new Error('标注的身份、位置、状态或日期无效。');
    }
    ids.add(value.id);
    return {
      id: value.id,
      title: field(value.title, '主题', 120),
      author: field(value.author, '记录人', 80),
      text: field(value.text, '说明', 2200),
      category: value.category,
      horizon: field(value.horizon, '层界标识', 100),
      side: value.side,
      station: value.station,
      depth: value.depth,
      created: value.created,
      updated: value.updated,
    };
  });
}

export function writeNotes(records: FieldNote[]): string {
  return JSON.stringify({ format: 'stratasketch-field-notes/1', records }, null, 2) + '\n';
}

export function mergeNotes(existing: FieldNote[], input: FieldNote[]) {
  const matches = new Map(existing.map(item => [item.id, item]));
  const conflicts = [];
  let additions = 0;
  for (const row of input) {
    const current = matches.get(row.id);
    if (!current) {
      matches.set(row.id, row);
      additions += 1;
    } else if (JSON.stringify(current) !== JSON.stringify(row)) {
      conflicts.push(row.id);
    }
  }
  if (matches.size > 2000) throw new Error('地质记录最多保留 2000 条。');
  return { rows: [...matches.values()], conflicts, additions };
}
