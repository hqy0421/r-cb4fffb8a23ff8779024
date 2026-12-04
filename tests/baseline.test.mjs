import test from 'node:test';
import assert from 'node:assert/strict';
import { controlPoint, syntheticSection } from '../dist/src/model/section.js';
import { contacts, topologyIssue } from '../dist/src/topology/contacts.js';
import { nudgeDepth, propose, proposeThrow, Session } from '../dist/src/editor/session.js';
import { projection } from '../dist/src/scene/profile.js';
import { readSnapshot, writeSnapshot, writeSvg } from '../dist/src/release/package.js';

const westTip = { horizon: 'tuff-base', side: 'west', index: 3 };
const eastTip = { horizon: 'tuff-base', side: 'east', index: 0 };
const initial = () => ({ section: syntheticSection(), exaggeration: 1 });

test('fault contact partition includes both staggered interfaces and omits mere touches', () => {
  const { section } = initial();
  assert.equal(topologyIssue(section), undefined);
  assert.deepEqual(contacts(section).map(c => [c.west, c.east, c.from, c.to]), [
    ['tuff', 'tuff', 34, 54], ['sand', 'tuff', 54, 72], ['sand', 'sand', 72, 91],
    ['shale', 'sand', 91, 109], ['shale', 'shale', 109, 126],
  ]);
  const aligned = proposeThrow(section, 0).section;
  assert.deepEqual(contacts(aligned).map(c => [c.west, c.east]), [
    ['tuff', 'tuff'], ['sand', 'sand'], ['shale', 'shale'],
  ]);
});

test('crossing snaps only a nearby endpoint, with station and side identity intact', () => {
  const { section } = initial();
  const westDrag = propose(section, westTip, { x: 1098, z: 59 }, 12);
  assert.equal(westDrag.snapped, true);
  assert.deepEqual(controlPoint(westDrag.section, westTip), { x: 1090, z: 59 });
  assert.deepEqual(controlPoint(westDrag.section, eastTip), { x: 1090, z: 77 });
  assert.equal(controlPoint(section, westTip).z, 54);
  const eastDrag = propose(section, eastTip, { x: 1080, z: 71 }, 12);
  assert.equal(eastDrag.snapped, true);
  assert.equal(controlPoint(eastDrag.section, westTip).z, 53);
  for (const rejected of [
    propose(section, westTip, { x: 1103, z: 59 }, 12),
    propose(section, { ...westTip, index: 2 }, { x: 1091, z: 55 }, 12),
    propose(section, westTip, { x: 1093, z: 17 }, 12),
  ]) {
    assert.ok(rejected.issue);
    assert.equal(rejected.section, section);
  }
});

test('wrong layer order and impossible throw are rejected atomically', () => {
  const { section } = initial();
  const adjacent = { ...eastTip, index: 1 };
  assert.ok(propose(section, adjacent, { x: 1140, z: 107 }, 12).issue);
  const invalid = proposeThrow(section, 80);
  assert.ok(invalid.issue);
  assert.strictEqual(invalid.section, section);
  const good = proposeThrow(section, -8).section;
  assert.equal(good.fault.throw, -8);
  assert.equal(controlPoint(good, eastTip).z - controlPoint(good, westTip).z, -8);
  assert.equal(controlPoint(good, adjacent).z, 68);
});

test('a view change preserves world coordinates across exaggeration', () => {
  const { section } = initial();
  for (const scale of [.5, 1, 1.8, 2.5]) {
    const p = projection(section, scale);
    const point = p.unproject(p.x(1090), p.y(54));
    assert.ok(Math.abs(point.x - 1090) < 1e-8);
    assert.ok(Math.abs(point.z - 54) < 1e-8);
  }
});

test('undo, redo and a fresh branch restore contact and paired geometry', () => {
  const start = initial();
  const session = new Session(start);
  const moved = propose(start.section, westTip, { x: 1098, z: 61 }, 12).section;
  session.commit({ ...start, section: moved });
  session.undo();
  assert.deepEqual(contacts(session.current.section), contacts(start.section));
  session.redo();
  assert.equal(controlPoint(session.current.section, eastTip).z, 79);
  session.undo();
  const branched = proposeThrow(start.section, -8).section;
  session.commit({ ...start, section: branched });
  assert.equal(session.canRedo, false);
  assert.equal(session.current.section.fault.throw, -8);
});

test('published snapshot restores view, layer endpoints and vector contacts', () => {
  const before = initial();
  const published = { section: proposeThrow(before.section, -8).section, exaggeration: 1.8 };
  const restored = readSnapshot(writeSnapshot(published));
  assert.deepEqual(restored, published);
  assert.equal(writeSvg(published), writeSvg(restored));
  assert.equal((writeSvg(restored).match(/<polygon /g) ?? []).length, 6);
  assert.equal((writeSvg(restored).match(/data-contact=/g) ?? []).length, contacts(restored.section).length);
  assert.doesNotMatch(writeSvg(restored), /data-control/);
  const session = new Session(before);
  session.commit(restored);
  session.undo();
  assert.equal(controlPoint(session.current.section, eastTip).z, 72);
  assert.equal(session.current.exaggeration, 1);
  const changed = JSON.parse(writeSnapshot(published));
  changed.section.horizons[1].depth.east[0] += 1;
  assert.throws(() => readSnapshot(JSON.stringify(changed)), /错距/);
  changed.format = 'stratasketch/0';
  assert.throws(() => readSnapshot(JSON.stringify(changed)), /版本/);
});

test('a held nudge settles at the last legal depth and one undo returns to the press state', () => {
  const start = initial();
  // Surface west fault tip sits at 16 m; surface east tip is held at 34 m by the throw.
  const surface = { horizon: 'surface', side: 'west', index: 3 };
  const partner = { horizon: 'surface', side: 'east', index: 0 };
  const down = nudgeDepth(start.section, surface, 16, 16 + 60, 12);
  assert.equal(down.limited, true);
  // The preview stops at the deepest legal depth, 51 m, where the east tip is still 18 m lower.
  assert.equal(down.depth, 51);
  assert.equal(controlPoint(down.draft.section, surface).z, 51);
  assert.equal(controlPoint(down.draft.section, partner).z, 69);
  // The preview never mutates the committed section.
  assert.equal(controlPoint(start.section, surface).z, 16);
  assert.equal(controlPoint(start.section, partner).z, 34);

  const session = new Session(start);
  session.commit({ ...start, section: down.draft.section });
  assert.equal(controlPoint(session.current.section, surface).z, down.depth);
  session.undo();
  assert.equal(controlPoint(session.current.section, surface).z, 16);
});

test('repeated steps stop on a limit instead of skipping past it', () => {
  const { section } = initial();
  const surface = { horizon: 'surface', side: 'west', index: 3 };
  let depth = 16;
  let draft;
  let limited = false;
  for (let count = 0; count < 10 && !limited; count += 1) {
    const step = nudgeDepth(section, surface, depth, depth + 5, 12);
    depth = step.depth;
    draft = step.draft ?? draft;
    limited = step.limited;
  }
  assert.equal(limited, true);
  assert.equal(depth, 51);
  assert.equal(controlPoint(draft.section, { horizon: 'surface', side: 'east', index: 0 }).z, depth + 18);
  // A nudge past the shallowest legal depth stops at 0 m rather than jumping the limit.
  const up = nudgeDepth(section, surface, 16, 16 - 30, 12);
  assert.equal(up.limited, true);
  assert.equal(up.depth, 0);
});
