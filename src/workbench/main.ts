import { newAnalysis } from './analysis.js';
import { propose, proposeThrow, Session } from '../editor/session.js';
import type { Draft } from '../editor/session.js';
import { controlPoint, controls, syntheticSection } from '../model/section.js';
import type { Control, Point, Side } from '../model/section.js';
import { readSnapshot, writeSnapshot, writeSvg } from '../release/package.js';
import { artwork, projection, width } from '../scene/profile.js';
import { contacts } from '../topology/contacts.js';

function element<T extends Element>(selector: string): T {
  const node = document.querySelector<T>(selector);
  if (!node) throw new Error('Missing workbench element: ' + selector);
  return node;
}

const session = new Session({ section: syntheticSection(), exaggeration: 1 });
const svg = element<SVGSVGElement>('#section');
const picker = element<HTMLSelectElement>('#control');
const scale = element<HTMLSelectElement>('#scale');
const throwField = element<HTMLInputElement>('#throw');
const file = element<HTMLInputElement>('#replay');
const undo = element<HTMLButtonElement>('#undo');
const redo = element<HTMLButtonElement>('#redo');
const editPanel = element<HTMLElement>('#point-tools');
const contactBody = element<HTMLTableSectionElement>('#contacts');
const status = element<HTMLElement>('#status');
let selected = 0;
let importGeneration = 0;
const snapRadius = 12;
type Gesture = { pointerId: number; control: Control; grab: Point; origin: Point; draft?: Draft };
let gesture: Gesture | undefined;

function announce(message: string): void {
  status.textContent = message;
}

function renderFigure(draft: Draft | undefined = undefined): void {
  const { exaggeration } = session.current;
  const section = draft?.section ?? session.current.section;
  const { height } = projection(section, exaggeration);
  svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
  svg.innerHTML = artwork(section, exaggeration, true, selected);
  const cells = contacts(section).map(contact => {
    const row = document.createElement('tr');
    const name = (id: string) => section.units.find(unit => unit.id === id)!.label;
    for (const value of [name(contact.west), name(contact.east), contact.from + '–' + contact.to + ' m']) {
      row.insertCell().textContent = value;
    }
    return row;
  });
  if (cells.length === 0) {
    const row = document.createElement('tr');
    const cell = row.insertCell();
    cell.colSpan = 3;
    cell.textContent = '断面上没有正长度的接触区间。';
    cells.push(row);
  }
  contactBody.replaceChildren(...cells);
  const control = controls(section)[selected];
  const point = controlPoint(section, control)!;
  element('#point-location').textContent = '里程 ' + point.x + ' m · 深度 ' + point.z + ' m';
}

function render(): void {
  const { section, exaggeration } = session.current;
  const points = controls(section);
  selected = Math.min(selected, points.length - 1);
  picker.replaceChildren(...points.map((point, index) => {
    const option = document.createElement('option');
    const horizon = section.horizons.find(item => item.id === point.horizon)!;
    const station = section.stations[point.side][point.index];
    option.value = String(index);
    option.textContent = horizon.label + ' · ' + (point.side === 'west' ? '西块' : '东块') + ' · ' + station + ' m';
    return option;
  }));
  picker.value = String(selected);
  scale.value = String(exaggeration);
  throwField.value = String(section.fault.throw);
  undo.disabled = !session.canUndo;
  redo.disabled = !session.canRedo;
  element('#profile-title').textContent = section.title;
  element('#datum').textContent = '参考点里程 ' + section.reference.station + ' m · 高程 ' + section.reference.elevation + ' m';
  const legend = section.units.map(unit => {
    const item = document.createElement('li');
    const swatch = document.createElement('span');
    swatch.style.backgroundColor = unit.color;
    swatch.setAttribute('aria-hidden', 'true');
    item.append(swatch, unit.label);
    return item;
  });
  element('#legend').replaceChildren(...legend);
  renderFigure();
}

function pointerPoint(event: PointerEvent): Point | undefined {
  const matrix = svg.getScreenCTM();
  if (!matrix) return undefined;
  const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
  const { section, exaggeration } = session.current;
  return projection(section, exaggeration).unproject(point.x, point.y);
}

function apply(draft: Draft, message: string): void {
  session.commit({ ...session.current, section: draft.section });
  render();
  announce(draft.issue ?? (draft.snapped ? '已在断层边成对吸附。' : message));
}

function cancelGesture(): void {
  if (!gesture) return;
  const { pointerId } = gesture;
  gesture = undefined;
  if (svg.hasPointerCapture(pointerId)) svg.releasePointerCapture(pointerId);
  renderFigure();
}

function movePoint(event: PointerEvent, active: Gesture): Draft | undefined {
  const cursor = pointerPoint(event);
  if (!cursor) return undefined;
  const point = { x: active.origin.x + cursor.x - active.grab.x, z: active.origin.z + cursor.z - active.grab.z };
  return propose(session.current.section, active.control, point, snapRadius);
}

svg.addEventListener('pointerdown', event => {
  if (event.button !== 0 || gesture || !(event.target instanceof SVGCircleElement)) return;
  const handle = event.target.dataset.control;
  const grab = pointerPoint(event);
  if (handle === undefined || !grab) return;
  const { section } = session.current;
  const control = controls(section)[Number(handle)];
  const origin = control && controlPoint(section, control);
  if (!origin) return;
  event.preventDefault();
  selected = Number(handle);
  picker.value = String(selected);
  gesture = { pointerId: event.pointerId, control, grab, origin };
  svg.setPointerCapture(event.pointerId);
  renderFigure();
});

svg.addEventListener('pointermove', event => {
  if (!gesture || gesture.pointerId !== event.pointerId) return;
  gesture.draft = movePoint(event, gesture);
  renderFigure(gesture.draft);
});

svg.addEventListener('pointerup', event => {
  if (!gesture || gesture.pointerId !== event.pointerId) return;
  const draft = movePoint(event, gesture);
  cancelGesture();
  if (draft) apply(draft, '已更新控制点。');
});

for (const eventName of ['pointercancel', 'lostpointercapture'] as const) {
  svg.addEventListener(eventName, event => {
    if (gesture?.pointerId !== event.pointerId) return;
    cancelGesture();
    announce('移动已取消。');
  });
}

function nudge(delta: number): void {
  cancelGesture();
  const { section } = session.current;
  const control = controls(section)[selected];
  const { x, z } = controlPoint(section, control)!;
  apply(propose(section, control, { x, z: z + delta }, snapRadius), '已调整控制点深度。');
}

picker.addEventListener('change', () => {
  cancelGesture();
  selected = Number(picker.value);
  renderFigure();
});
editPanel.addEventListener('keydown', event => {
  if (!(event.target instanceof HTMLButtonElement) || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
  event.preventDefault();
  nudge((event.key === 'ArrowUp' ? -1 : 1) * (event.shiftKey ? 5 : 1));
});
element('#shallower').addEventListener('click', () => nudge(-1));
element('#deeper').addEventListener('click', () => nudge(1));
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !gesture) return;
  cancelGesture();
  announce('移动已取消。');
});
scale.addEventListener('change', () => {
  cancelGesture();
  session.view(Number(scale.value));
  render();
  announce('已切换纵横比例。');
});
element<HTMLFormElement>('#fault-form').addEventListener('submit', event => {
  event.preventDefault();
  cancelGesture();
  apply(proposeThrow(session.current.section, throwField.valueAsNumber), '已设定断层错距。');
});
undo.addEventListener('click', () => {
  cancelGesture();
  session.undo();
  render();
  if (undo.disabled && !redo.disabled) redo.focus();
  announce('已撤销。');
});
redo.addEventListener('click', () => {
  cancelGesture();
  session.redo();
  render();
  if (redo.disabled && !undo.disabled) undo.focus();
  announce('已重做。');
});

function download(body: string, name: string, type: string): void {
  const url = URL.createObjectURL(new Blob([body], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

element('#publish-svg').addEventListener('click', () =>
  download(writeSvg(session.current), 'stratasketch.svg', 'image/svg+xml'));
element('#publish-data').addEventListener('click', () =>
  download(writeSnapshot(session.current), 'stratasketch.json', 'application/json'));

file.addEventListener('change', async () => {
  const source = file.files?.[0];
  file.value = '';
  if (!source) return;
  const attempt = ++importGeneration;
  try {
    const document = readSnapshot(await source.text());
    if (attempt !== importGeneration) return;
    cancelGesture();
    session.commit(document);
    selected = 0;
    render();
    announce('快照已回放，可撤销回到上一稿。');
  } catch (error) {
    if (attempt !== importGeneration) return;
    announce('快照无法回放。' + (error instanceof Error ? error.message : ''));
  }
});

render();

function locateAnalysis(side: Side, station: number, horizon?: string): void {
  const section = session.current.section;
  const at = section.stations[side].indexOf(station);
  const target = controls(section).findIndex(point => point.side === side && point.index === at &&
    (horizon === undefined || point.horizon === horizon));
  if (target < 0) return;
  selected = target;
  render();
  picker.focus({ preventScroll: false });
  announce('已定位 ' + station + ' m 的控制点。');
}

newAnalysis(element('#analysis'), () => session.current.section, locateAnalysis, section => {
  session.commit({ ...session.current, section });
  render();
}, document => {
  cancelGesture();
  session.commit(document);
  selected = 0;
  render();
}, () => session.current);
