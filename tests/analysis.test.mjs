import assert from 'node:assert/strict';
import test from 'node:test';
import { syntheticSection } from '../dist/src/model/section.js';
import { stationLog } from '../dist/src/model/inspection.js';
import { alignBorehole, borehole } from '../dist/src/model/boreholes.js';
import { levelCrossings } from '../dist/src/scene/cutpoints.js';
import { areaReport, faceReport } from '../dist/src/topology/metrics.js';
import { intervalArea } from '../dist/src/topology/interval-report.js';
import { readSurvey } from '../dist/src/release/survey-reader.js';
import { compareSurvey } from '../dist/src/topology/survey-checks.js';
import { contactMatrix } from '../dist/src/release/contact-matrix.js';
import { sheet, sheetHtml } from '../dist/src/release/report-sheet.js';
import { templateDocument, templates } from '../dist/src/editor/templates.js';

test('logs keep the two fault sides separate and use linear interpolation by real station', () => {
  const section = syntheticSection();
  assert.equal(stationLog(section, 'west', 1020).interfaces[1].depth, 49);
  assert.equal(stationLog(section, 'east', 1090).interfaces[1].depth, 72);
  assert.equal(stationLog(section, 'west', 1090).interfaces[1].depth, 54);
  const flat = levelCrossings(section, 14).find(item => item.flat && item.horizon === 'surface');
  assert.deepEqual([flat.start, flat.end], [960, 1000]);
});

test('survey matching reports old control locations and quoted method text', () => {
  const section = syntheticSection();
  const rows = readSurvey('id,station,side,horizon,elevation,uncertainty,method\nA,1040,west,surface,213,1,"field, verified"');
  const outcome = compareSurvey(section, rows)[0];
  assert.equal(outcome.residual, 0);
  assert.equal(outcome.method, 'field, verified');
  assert.equal(outcome.state, '在误差内');
  assert.throws(() => readSurvey('id,station,side,horizon,elevation,uncertainty,method\nA,1040,south,surface,213,1,a'));
});

test('borehole depth reference is independent of the section reference', () => {
  const section = syntheticSection();
  const record = borehole({ id: 'b-001', title: 'Checking collar', station: 1000, side: 'west', collar: 222,
    beds: [{ observed: 'reported tuff', from: 0, to: 28 }] });
  const aligned = alignBorehole(section, record);
  assert.equal(aligned.offset, 8);
  assert.equal(aligned.candidates[0].units[0].from, 14);
  assert.equal(aligned.candidates[0].uncovered, 6);
});

test('interval areas, whole profile and contact totals are consistent', () => {
  const section = syntheticSection();
  const complete = areaReport(section).filter(item => item.side === 'west');
  const intervals = intervalArea(section, 'west', 960, 1090);
  assert.deepEqual(complete.map(item => item.area), intervals.map(item => item.area));
  const row = contactMatrix(section);
  assert.equal(row.totals.reduce((x, y) => x+y, 0), faceReport(section).total);
});

test('templates are valid and a report quotes labels without treating them as markup', () => {
  for (const item of templates) assert.ok(templateDocument(item.key).section.horizons.length);
  const report = sheet(templateDocument('west-valley'), { subject: '<draft>', author: 'A&B', comments: '<tag>',
    facts: true, layers: true, face: true });
  const value = sheetHtml(report);
  assert.match(value, /&lt;draft&gt;/);
  assert.match(value, /A&amp;B/);
  assert.match(value, /&lt;tag&gt;/);
});
