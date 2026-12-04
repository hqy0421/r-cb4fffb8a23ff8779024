import { alignBorehole, bedLines, borehole, readBoreholes, writeBoreholes } from '../model/boreholes.js';
import type { Borehole } from '../model/boreholes.js';
import { nearestStation } from '../model/inspection.js';
import { csv, quantity } from '../release/tables.js';
import type { Side } from '../model/section.js';
import type { Locate } from './analysis.js';
import type { SectionSource } from './inspection.js';
import { button, choose, download, facts, guarded, input, labelled, message, node, numeric,
  panel, row, sideChoices, sideNames, table } from './widgets.js';

export function boreholeView(get: SectionSource, locate: Locate): HTMLElement {
  const id = input('');
  const title = input('');
  const position = input('', 'number');
  const collar = input('', 'number');
  const side = choose(sideChoices);
  const beds = node('textarea');
  beds.rows = 5;
  beds.placeholder = '0 | 12 | 表层碎屑';
  const dataset = node('div'), result = node('div'), status = message();
  const search = input('', 'search');
  const imported = input('', 'file');
  imported.accept = '.json,application/json';
  let entries: Borehole[] = [];
  let active = '';
  let round = 0;

  function form(item?: Borehole): void {
    active = item?.id ?? '';
    id.value = active;
    id.readOnly = Boolean(item);
    title.value = item?.title ?? '';
    side.value = item?.side ?? 'west';
    position.value = String(item?.station ?? get().stations.west[0]);
    collar.value = String(item?.collar ?? get().reference.elevation);
    beds.value = (item?.beds ?? []).map(record => record.from + ' | ' + record.to + ' | ' + record.observed).join('\n');
    result.replaceChildren();
  }

  function select(): Borehole {
    return borehole({ id: id.value, title: title.value, side: side.value, station: numeric(position, '里程'),
      collar: numeric(collar, '孔口高程'), beds: bedLines(beds.value) });
  }

  function compare(): ReturnType<typeof alignBorehole> {
    const record = alignBorehole(get(), select());
    const columns = ['观测层', '孔深范围（m）', '对应剖面深度（m）', '重叠的剖面层体', '剖面外（m）'];
    result.replaceChildren(facts([['钻孔', record.borehole.id], ['孔口高程换算量', quantity(record.offset) + ' m'],
      ['剖面位置', sideNames[record.log.side] + ' / ' + record.log.station + ' m']]),
      table(columns, record.candidates.map(item => [item.observed, item.from + '–' + item.to,
        quantity(item.sectionFrom) + '–' + quantity(item.sectionTo),
        item.units.map(row => row.label + '（' + quantity(row.thickness) + ' m）').join('、') || '无',
        quantity(item.uncovered)])));
    return record;
  }

  function draw(): void {
    const query = search.value.trim().toLocaleLowerCase();
    const data = entries.filter(item => [item.id, item.title, item.station, sideNames[item.side]].join(' ').toLowerCase().includes(query));
    dataset.replaceChildren(table(['孔号', '说明', '断块', '里程', '孔口高程', '观测层', '操作'],
      data.map(item => [item.id, item.title, sideNames[item.side], item.station, item.collar,
        item.beds.length, button('打开钻孔', () => form(item))])));
  }

  function add(): void {
    const current = select();
    if (!active && entries.some(row => row.id === current.id)) throw new Error('已有同名钻孔编号。');
    if (!active && entries.length >= 1000) throw new Error('最多可列出 1000 个钻孔。');
    entries = active ? entries.map(row => row.id === active ? current : row) : [...entries, current];
    form(current);
    draw();
    status.textContent = '已记录 ' + current.id + '，下载钻孔文件以便下次复用。';
  }

  function exportCsv(): void {
    const checked = compare();
    const fields = ['钻孔', '断块', '里程', '观测层', '孔深起', '孔深止', '剖面起深', '剖面止深',
      '剖面层体', '重叠起深', '重叠止深', '剖面外'];
    const rows = checked.candidates.flatMap(item => {
      const base = [checked.borehole.id, checked.borehole.side, checked.borehole.station,
        item.observed, item.from, item.to, item.sectionFrom, item.sectionTo];
      return item.units.length ? item.units.map(unit => [...base, unit.label, unit.from, unit.to, item.uncovered]) :
        [[...base, '', '', '', item.uncovered]];
    });
    download('borehole-alignment.csv', csv(fields, rows), 'text/csv;charset=utf-8');
  }

  imported.addEventListener('change', guarded(status, async () => {
    const ticket = ++round;
    const value = imported.files?.[0];
    if (!value) return;
    if (value.size > 6 * 1024 * 1024) throw new Error('钻孔文件不能超过 6 MiB。');
    const result = readBoreholes(await value.text());
    if (ticket !== round) return;
    entries = result;
    imported.value = '';
    form();
    draw();
    status.textContent = '已加载 ' + result.length + ' 个钻孔。';
  }));
  search.addEventListener('input', draw);
  form();
  draw();
  return panel('钻孔记录核对', row(labelled('载入钻孔文件', imported),
    button('保存钻孔 JSON', () => download('boreholes.json', writeBoreholes(entries), 'application/json')),
    labelled('查找钻孔', search), button('新建钻孔', () => form())), dataset,
    panel('钻孔资料', row(labelled('孔号', id), labelled('说明', title), labelled('断块', side)),
      row(labelled('孔口里程（m）', position), labelled('孔口高程（m）', collar)),
      labelled('观测分层（每行：起深 | 止深 | 层体）', beds), row(
        button('记录钻孔', guarded(status, add)),
        button('在当前剖面核对', guarded(status, () => { compare(); })),
        button('定位控制站', guarded(status, () => {
          const choice = side.value as Side;
          locate(choice, nearestStation(get(), choice, numeric(position, '里程')));
        })),
        button('导出孔层对照', guarded(status, exportCsv)),
        button('移除钻孔', guarded(status, () => {
          if (!active) throw new Error('请先打开要移除的钻孔。');
          if (confirm('删除钻孔 ' + active + '？')) {
            entries = entries.filter(item => item.id !== active);
            form();
            draw();
          }
        })))),
    result, status);
}
