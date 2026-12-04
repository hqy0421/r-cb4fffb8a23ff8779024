import type { Document } from '../editor/session.js';
import { artwork, projection, width, xml } from '../scene/profile.js';
import { layerLegend, locality } from '../scene/legend.js';
import { quantity } from './tables.js';

export type SheetOptions = {
  author: string;
  subject: string;
  comments: string;
  layers: boolean;
  facts: boolean;
  face: boolean;
};

const safe = (value: string | number) => xml(String(value));

function shortText(value: string, limit: number, label: string): string {
  if (typeof value !== 'string' || value.length > limit) throw new Error(label + '不能超过 ' + limit + ' 字。');
  return value.trim();
}

export function sheet(document: Document, options: SheetOptions) {
  const subject = shortText(options.subject, 130, '图名') || document.section.title;
  const comments = shortText(options.comments, 1800, '图注');
  const author = shortText(options.author, 100, '制图人');
  const { section, exaggeration } = document;
  const plot = projection(section, exaggeration);
  const localityInfo = locality(section);
  const vector = '<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="' + xml(subject) +
    '" viewBox="0 0 ' + width + ' ' + plot.height + '">' + artwork(section, exaggeration) + '</svg>';
  return { subject, comments, author, vector, legend: layerLegend(section), locality: localityInfo, exaggeration,
    sections: { layers: options.layers, facts: options.facts, face: options.face } };
}

type Sheet = ReturnType<typeof sheet>;

function rows(items: Array<[string, string | number]>): string {
  return items.map(([label, value]) => '<tr><th scope="row">' + safe(label) + '</th><td>' + safe(value) + '</td></tr>').join('');
}

function legend(report: Sheet): string {
  const fields = ['层体', '西侧面积（m²）', '东侧面积（m²）', '最薄（m）', '最厚（m）'];
  const head = '<thead><tr>' + fields.map(value => '<th scope="col">' + safe(value) + '</th>').join('') + '</tr></thead>';
  const lines = report.legend.map(row => {
    const style = /^#[0-9a-f]{6}$/i.test(row.color) ? row.color : '#d7d7d0';
    const cells = [quantity(row.twoBlock[0]), quantity(row.twoBlock[1]), quantity(row.minimum), quantity(row.maximum)];
    return '<tr><th scope="row"><span class="swatch" style="background:' + style + '"></span>' + safe(row.name) +
      '</th>' + cells.map(value => '<td>' + safe(value) + '</td>').join('') + '</tr>';
  }).join('');
  return '<h2>层体图例</h2><table>' + head + '<tbody>' + lines + '</tbody></table>';
}

export function sheetHtml(report: Sheet): string {
  const { locality: item, sections } = report;
  const details: Array<[string, string | number]> = [
    ['实测里程', item.plot.first + ' 至 ' + item.plot.last + ' m'],
    ['高程范围', quantity(item.elevations.low) + ' 至 ' + quantity(item.elevations.high) + ' m'],
    ['基准高程', item.elevations.reference + ' m'],
    ['纵横比', report.exaggeration + '×'],
  ];
  if (item.deepest) details.push(['最深控制站', item.deepest.station + ' m · 深度 ' + item.deepest.depth + ' m']);
  const face: Array<[string, string | number]> = [
    ['断层里程', item.face.station + ' m'], ['垂向错距', item.face.offset + ' m'],
    ['接触长度', quantity(item.face.length) + ' m'], ['同层接触', quantity(item.face.matching) + ' m'],
  ];
  const documentStyle = [
    'body{font:16px system-ui, sans-serif;margin:3rem auto;max-width:960px;padding:0 1.2rem;color:#192725}',
    'h1{margin-bottom:.2rem} h2{font-size:1.25rem;margin:1.2rem 0 .4rem}',
    'svg{width:100%;height:auto} table{border-collapse:collapse;width:100%}',
    'th,td{text-align:left;vertical-align:top;padding:.35rem .6rem;border-bottom:1px solid #ddd}',
    '.swatch{width:1em;height:1em;display:inline-block;border:1px solid #333;margin-right:.45em}',
    '.caption{white-space:pre-wrap;overflow-wrap:anywhere} @media print{body{margin:0}table,tr{break-inside:avoid}}',
  ].join('');
  return '<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width">' +
    '<title>' + safe(report.subject) + '</title><style>' + documentStyle + '</style><main><h1>' + safe(report.subject) +
    '</h1>' + (report.author ? '<p>制图 · ' + safe(report.author) + '</p>' : '') + report.vector +
    (report.comments ? '<p class="caption">' + safe(report.comments) + '</p>' : '') +
    (sections.facts ? '<h2>测绘口径</h2><table>' + rows(details) + '</table>' : '') +
    (sections.layers ? legend(report) : '') +
    (sections.face ? '<h2>断层记录</h2><table>' + rows(face) + '</table>' : '') + '</main></html>\n';
}
