import { stationDirectory, stationLog } from '../model/inspection.js';
import type { Section, Side } from '../model/section.js';
import { areaReport, faceReport, slopes } from '../topology/metrics.js';

export function cell(value: string | number | boolean | undefined): string {
  if (value == null) return '';
  let text = String(value);
  if (typeof value === 'string' && /^[\s\uFEFF]*[=+@-]/.test(text)) text = "'" + text;
  if (/[",\r\n]/.test(text)) return '"' + text.replaceAll('"', '""') + '"';
  return text;
}

export function csv(columns: string[], records: Array<Array<string | number | boolean | undefined>>): string {
  return '\uFEFF' + [columns, ...records].map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
}

export function quantity(number: number, digits = 2): number {
  return Number(number.toFixed(digits));
}

export function stationCsv(section: Section, side?: Side, station?: number): string {
  const stations = side && station !== undefined ? [stationLog(section, side, station)] : stationDirectory(section);
  const columns = ['剖面', '断块', '里程_m', '取值', '层界', '深度_m', '高程_m'];
  return csv(columns, stations.flatMap(point => point.interfaces.map(row => [
    section.title, point.side, point.station, point.measured ? '实测站' : '插值', row.label,
    quantity(row.depth), quantity(row.elevation),
  ])));
}

export function measureCsv(section: Section, kind: string): string {
  if (kind === 'area') {
    return csv(['断块', '层体', '截面积_m²', '展布_m', '最小厚度_m', '最大厚度_m', '平均厚度_m'],
      areaReport(section).map(row => [row.side, row.label, quantity(row.area), quantity(row.span),
        quantity(row.minimum), quantity(row.maximum), quantity(row.average)]));
  }
  if (kind === 'slope') {
    return csv(['断块', '层界', '起点_m', '止点_m', '实距_m', '高差_m', '坡角_度'],
      slopes(section).map(row => [row.side, row.label, row.from, row.to, row.run, quantity(row.rise),
        quantity(row.inclination)]));
  }
  if (kind === 'contact') {
    return csv(['西块', '东块', '浅端_m', '深端_m', '接触长度_m', '是否同层体'],
      faceReport(section).pieces.map(row => [row.westLabel, row.eastLabel, row.from, row.to,
        quantity(row.length), row.sameUnit]));
  }
  throw new Error('请选择统计表类型。');
}
