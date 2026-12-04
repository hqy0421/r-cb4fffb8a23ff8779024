import type { Document } from './session.js';
import { readSnapshot, writeSnapshot } from '../release/package.js';

export type SavedSheet = { key: string; name: string; remark: string; saved: string; snapshot: string };

const storageKey = 'stratasketch/saved-copies/1';

function checked(text: unknown, field: string, limit: number): string {
  if (typeof text !== 'string' || !text.trim() || text.length > limit) throw new Error(field + '须为 1–' + limit + ' 字。');
  return text.trim();
}

export function readCopies(raw: string): SavedSheet[] {
  const parsed = JSON.parse(raw);
  if (!parsed || parsed.format !== storageKey || !Array.isArray(parsed.entries) || parsed.entries.length > 35) {
    throw new Error('剖面收藏文件格式或数量无效。');
  }
  const entries = parsed.entries.map((row: SavedSheet) => {
    if (!row || !Number.isFinite(Date.parse(row.saved)) || typeof row.snapshot !== 'string') {
      throw new Error('收藏的日期或快照无效。');
    }
    readSnapshot(row.snapshot);
    return { key: checked(row.key, '收藏编号', 64), name: checked(row.name, '收藏名', 100),
      remark: checked(row.remark, '备注', 450), saved: row.saved, snapshot: row.snapshot };
  }) as SavedSheet[];
  if (new Set(entries.map(item => item.key)).size !== entries.length) throw new Error('同一收藏编号重复。');
  return entries;
}

export function writeCopies(entries: SavedSheet[]): string {
  return JSON.stringify({ format: storageKey, entries }, null, 2);
}

export function localCopies(): SavedSheet[] {
  const original = localStorage.getItem(storageKey);
  return original ? readCopies(original) : [];
}

export function persistCopies(entries: SavedSheet[]): void {
  localStorage.setItem(storageKey, writeCopies(entries));
}

export function newCopy(name: string, remark: string, document: Document): SavedSheet {
  return { key: crypto.randomUUID(), name: checked(name, '收藏名', 100), remark: checked(remark, '备注', 450),
    saved: new Date().toISOString(), snapshot: writeSnapshot(document) };
}

export function searchCopies(entries: SavedSheet[], search: string): SavedSheet[] {
  const terms = search.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return entries.filter(item => {
    const title = readSnapshot(item.snapshot).section.title;
    const text = [title, item.name, item.remark, item.saved].join(' ').toLowerCase();
    return terms.every(word => text.includes(word));
  }).sort((a, b) => b.saved.localeCompare(a.saved));
}
