import { controlPoint, controls, depths, sides } from '../model/section.js';
import type { Point, Section } from '../model/section.js';
import { contacts } from '../topology/contacts.js';

export const width = 840;
export const padding = 48;
const plotWidth = width - 2 * padding;

export function projection(section: Section, exaggeration: number) {
  const left = section.stations.west[0];
  const right = section.stations.east.at(-1)!;
  const horizontal = plotWidth / (right - left);
  const vertical = horizontal * exaggeration;
  return {
    height: Math.ceil(2 * padding + (depths.max - depths.min) * vertical),
    x: (station: number) => padding + (station - left) * horizontal,
    y: (depth: number) => padding + (depth - depths.min) * vertical,
    unproject: (x: number, y: number): Point => ({
      x: left + (x - padding) / horizontal,
      z: depths.min + (y - padding) / vertical,
    }),
  };
}

export function xml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}

export function artwork(section: Section, exaggeration: number, interactive = false, selected = -1): string {
  const p = projection(section, exaggeration);
  const xy = (x: number, z: number) => p.x(x) + ',' + p.y(z);
  const fx = p.x(section.fault.station);
  const layers = sides.map(side => {
    const xs = section.stations[side];
    const lines = section.horizons.map(h => h.depth[side].map((z, i) => xy(xs[i], z)));
    return section.units.map((unit, i) =>
      '<polygon data-unit="' + xml(unit.id) + '" data-side="' + side + '" fill="' + xml(unit.color) +
      '" stroke="#253738" stroke-width="1.15" points="' + lines[i].concat(lines[i + 1].slice().reverse()).join(' ') +
      '"><title>' + xml(unit.label) + '</title></polygon>').join('');
  }).join('');
  const grids = [0, 40, 80, 120, 160].map(z => {
    const y = p.y(z);
    return '<path d="M48 ' + y + 'H792" stroke="#bfc5bf" stroke-dasharray="2 5"/>' +
      '<text x="42" y="' + (y + 4) + '" text-anchor="end">' + (section.reference.elevation - z) + '</text>';
  }).join('');
  const stations = [...section.stations.west, ...section.stations.east.slice(1)].map(x =>
    '<text x="' + p.x(x) + '" y="' + (p.height - 17) + '" text-anchor="middle">' +
    Math.round((x - section.reference.station) * 100) / 100 + '</text>').join('');
  const intersections = contacts(section).map(c =>
    '<line data-contact="' + xml(c.west + '/' + c.east) + '" x1="' + (fx + 6) + '" x2="' + (fx + 6) +
    '" y1="' + p.y(c.from) + '" y2="' + p.y(c.to) + '" stroke="#20544d" stroke-width="4">' +
    '<title>' + xml(c.west + ' / ' + c.east + ' · ' + c.from + '–' + c.to + ' m') + '</title></line>').join('');
  const handles = interactive ? controls(section).map((control, index) => {
    const point = controlPoint(section, control)!;
    return '<circle data-control="' + index + '" cx="' + p.x(point.x) + '" cy="' + p.y(point.z) +
      '" r="' + (index === selected ? 6 : 4) + '" fill="' + (index === selected ? '#ca592e' : '#fffaf3') +
      '" stroke="#324442" stroke-width="1.5"/>';
  }).join('') : '';
  return '<title>' + xml(section.title) + '</title><desc>深度向下，水平距离相对剖面基准，纵横比例 ' +
    exaggeration + '。断层错距 ' + section.fault.throw + ' 米。</desc>' +
    '<rect width="' + width + '" height="' + p.height + '" fill="#fbf8ef"/>' +
    '<g fill="#475652" font-size="12" font-family="system-ui,sans-serif">' +
    '<text x="48" y="24">高程 m</text><text x="792" y="24" text-anchor="end">相对里程 m · 纵横比 ' +
    exaggeration + '×</text>' + grids + stations + '</g>' + layers +
    '<line x1="' + fx + '" x2="' + fx + '" y1="31" y2="' + (p.height - 36) +
    '" stroke="#8a382c" stroke-width="2.2" stroke-dasharray="7 4"><title>断层，错距 ' + section.fault.throw +
    ' m</title></line>' + intersections + handles;
}
