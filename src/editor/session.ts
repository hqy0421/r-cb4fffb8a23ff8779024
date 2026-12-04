import { controlPoint, faultIndex } from '../model/section.js';
import type { Control, Point, Section } from '../model/section.js';
import { topologyIssue } from '../topology/contacts.js';

export type Draft = { section: Section; issue?: string; snapped?: boolean };

export function propose(section: Section, control: Control, point: Point, snapRadius: number): Draft {
  const original = controlPoint(section, control);
  if (!original || !Number.isFinite(point.x) || !Number.isFinite(point.z)) {
    return { section, issue: '控制点位置无效。' };
  }
  const atFault = control.index === faultIndex(section, control.side);
  const crossing = control.side === 'west' ? point.x > section.fault.station : point.x < section.fault.station;
  if (crossing && (!atFault || Math.abs(point.x - section.fault.station) > snapRadius)) {
    return { section, issue: '仅断层端点可以在断层附近成对吸附。' };
  }
  const z = Math.round(point.z);
  if (z === original.z) return { section, snapped: crossing };
  const next = structuredClone(section);
  const horizon = next.horizons.find(item => item.id === control.horizon)!;
  horizon.depth[control.side][control.index] = z;
  if (atFault) {
    const partner = control.side === 'west' ? 'east' : 'west';
    horizon.depth[partner][faultIndex(next, partner)] = z + (partner === 'east' ? next.fault.throw : -next.fault.throw);
  }
  const issue = topologyIssue(next);
  return issue ? { section, issue } : { section: next, snapped: crossing };
}

export type Nudge = { depth: number; draft?: Draft; limited: boolean };

// Walk from the last legal depth toward the requested one, stopping at the last
// legal step if a thickness or depth limit is reached. The returned draft always
// matches the returned depth so a preview can be held across repeated keypresses.
export function nudgeDepth(section: Section, control: Control, from: number, to: number, snapRadius: number): Nudge {
  const point = controlPoint(section, control);
  if (!point || !Number.isFinite(to)) return { depth: from, limited: true };
  const direction = Math.sign(to - from);
  if (!direction) return { depth: from, limited: false };
  let depth = from;
  let draft: Draft | undefined;
  let limited = false;
  while (true) {
    const next = depth + direction;
    if (direction > 0 ? next > to : next < to) break;
    // The walk settles on the deepest legal depth even when only the holding state moves.
    const attempt = propose(section, control, { x: point.x, z: next }, snapRadius);
    if (attempt.issue) {
      limited = true;
      break;
    }
    depth = next;
    if (attempt.section !== section) draft = attempt;
    if (next === to) break;
  }
  return { depth, draft, limited };
}

export function proposeThrow(section: Section, value: number): Draft {
  if (value === section.fault.throw) return { section };
  if (!Number.isInteger(value)) return { section, issue: '错距须为整数米。' };
  const next = structuredClone(section);
  next.fault.throw = value;
  for (const horizon of next.horizons) {
    horizon.depth.east[0] = horizon.depth.west[faultIndex(next, 'west')] + value;
  }
  const issue = topologyIssue(next);
  return issue ? { section, issue } : { section: next };
}

export type Document = { section: Section; exaggeration: number };

export class Session {
  #past: Document[] = [];
  #future: Document[] = [];
  #current: Document;

  constructor(document: Document) {
    this.#current = document;
  }

  get current(): Document { return this.#current; }
  get canUndo(): boolean { return this.#past.length > 0; }
  get canRedo(): boolean { return this.#future.length > 0; }

  view(exaggeration: number): void {
    this.#current = { ...this.#current, exaggeration };
  }

  commit(document: Document): void {
    if (document.section === this.#current.section && document.exaggeration === this.#current.exaggeration) return;
    this.#past.push(this.#current);
    this.#current = document;
    this.#future = [];
  }

  undo(): void {
    const previous = this.#past.pop();
    if (!previous) return;
    this.#future.push(this.#current);
    this.#current = previous;
  }

  redo(): void {
    const next = this.#future.pop();
    if (!next) return;
    this.#past.push(this.#current);
    this.#current = next;
  }
}
