import type { Side } from '../model/section.js';

export type Sample = {
  id: string;
  station: number;
  side: Side;
  horizon: string;
  elevation: number;
  uncertainty: number;
  method: string;
};

const required = ['id', 'station', 'side', 'horizon', 'elevation', 'uncertainty', 'method'];

function csvError(line: number, message: string): never {
  throw new Error('第 ' + line + ' 行：' + message);
}

function splitRows(data: string): string[][] {
  const rows: string[][] = [];
  let item = '';
  let line = 1;
  let quoted = false;
  let closed = false;
  let record: string[] = [];
  const next = () => {
    record.push(item.trim());
    item = '';
    closed = false;
  };
  const finish = () => {
    next();
    if (record.some(Boolean)) rows.push(record);
    record = [];
  };
  for (let index = 0; index < data.length; index += 1) {
    const ch = data[index];
    if (quoted) {
      if (ch === '"' && data[index + 1] === '"') {
        item += '"';
        index += 1;
      } else if (ch === '"') {
        quoted = false;
        closed = true;
      } else {
        if (ch === '\n') line += 1;
        item += ch;
      }
      continue;
    }
    if (ch === ',') {
      next();
    } else if (ch === '\r' || ch === '\n') {
      finish();
      if (ch === '\r' && data[index + 1] === '\n') index += 1;
      line += 1;
    } else if (ch === '"' && !item && !closed) {
      quoted = true;
    } else if (closed && ch.trim()) {
      csvError(line, '引号结束后需紧跟分隔符。');
    } else if (ch === '"') {
      csvError(line, '文字中的引号须置于成对引号内。');
    } else {
      item += ch;
    }
  }
  if (quoted) csvError(line, '缺少结束引号。');
  if (item || record.length || closed) finish();
  return rows;
}

function numeric(raw: string, label: string, row: number): number {
  if (!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw) || !Number.isFinite(Number(raw))) {
    csvError(row, label + '须为有限数值。');
  }
  return Number(raw);
}

export function readSurvey(source: string): Sample[] {
  if (source.length > 3 * 1024 * 1024 || source.includes('\0')) throw new Error('请选择有效且不超过 3 MiB 的现场测量表。');
  const data = splitRows(source.replace(/^\uFEFF/, ''));
  const header = data.shift()?.map(value => value.toLowerCase()) ?? [];
  if (header.length !== required.length || new Set(header).size !== required.length ||
      !required.every(key => header.includes(key))) {
    throw new Error('测量表需要列 id, station, side, horizon, elevation, uncertainty, method。');
  }
  const positions = new Map(header.map((value, index) => [value, index]));
  if (data.length > 5000) throw new Error('一次最多读取 5000 个测点。');
  const ids = new Set();
  return data.map((parts, index) => {
    const row = index + 2;
    if (parts.length !== required.length) csvError(row, '字段数不符。');
    const field = (name: string) => parts[positions.get(name)!];
    const id = field('id');
    const side = field('side');
    const horizon = field('horizon');
    const method = field('method');
    if (!id || id.length > 100 || ids.has(id)) csvError(row, '测点编号须为唯一非空文本。');
    if (side !== 'west' && side !== 'east') csvError(row, '断块须为 west 或 east。');
    if (!horizon || horizon.length > 100 || !method || method.length > 150) csvError(row, '填写层界编号和测量来源。');
    const uncertainty = numeric(field('uncertainty'), '误差', row);
    if (uncertainty < 0 || uncertainty > 160) csvError(row, '误差范围须为 0–160 米。');
    ids.add(id);
    return { id, side, horizon, method, uncertainty,
      station: numeric(field('station'), '里程', row), elevation: numeric(field('elevation'), '高程', row) };
  });
}
