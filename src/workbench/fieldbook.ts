import { mergeNotes, newNote, noteKinds, notesFor, parseNotes, writeNotes } from '../editor/fieldbook.js';
import type { FieldNote, NoteKind, NoteView } from '../editor/fieldbook.js';
import type { Side } from '../model/section.js';
import { csv, quantity } from '../release/tables.js';
import type { SectionSource } from './inspection.js';
import { button, choose, download, facts, guarded, input, labelled, message, node, panel,
  refill, row, sideChoices, sideNames, table } from './widgets.js';

const storageKey = 'stratasketch/field-notes/1';

export function fieldbookView(get: SectionSource, locate: (side: Side, station: number, horizon?: string) => void): HTMLElement {
  const status = message();
  let notes: FieldNote[] = [];
  try {
    const existed = localStorage.getItem(storageKey);
    if (existed) notes = parseNotes(existed);
  } catch (error) {
    status.textContent = '地质记录未从浏览器恢复。' + (error instanceof Error ? error.message : '');
  }
  const selection = choose([['', '全部类别'], ...noteKinds.map(value => [value, value] as [string, string])]);
  const find = input('', 'search');
  const title = input('');
  const author = input('');
  const category = choose(noteKinds.map(value => [value, value]));
  const side = choose(sideChoices);
  const station = choose([]);
  const horizon = choose([]);
  const body = node('textarea');
  body.rows = 5;
  body.maxLength = 2200;
  title.maxLength = 120;
  author.maxLength = 80;
  const grid = node('div');
  const stored = node('div');
  const description = node('div');
  const formTitle = node('h4', '新建地质记录');
  let selected: NoteView | undefined;
  let revision = 0;

  function positions(): void {
    const section = get();
    refill(station, section.stations[side.value as Side].map(value => [String(value), value + ' m']));
    refill(horizon, section.horizons.map(item => [item.id, item.label]));
  }

  function show(note?: NoteView): void {
    selected = note;
    formTitle.textContent = note ? '编辑地质记录' : '新建地质记录';
    side.disabled = station.disabled = horizon.disabled = Boolean(note);
    if (note) side.value = note.side;
    positions();
    if (note) {
      station.value = String(note.station);
      horizon.value = note.horizon;
    }
    title.value = note?.title ?? '';
    author.value = note?.author ?? author.value;
    category.value = note?.category ?? noteKinds[0];
    body.value = note?.text ?? '';
    description.replaceChildren(note ? facts([
      ['记录时的位置', sideNames[note.side] + ' · ' + note.station + ' m · ' + note.horizon],
      ['记录深度', note.depth + ' m'], ['当前对应', note.state],
      ['最近修改', note.updated.replace('T', ' ').replace('Z', ' UTC')],
    ]) : node('p', '选一个实际控制站和层界，记录现场依据。', 'muted'));
  }

  function refresh(): void {
    const entries = notesFor(get(), notes, find.value, selection.value);
    const records = entries.map(item => [
      item.category, item.title, item.author, sideNames[item.side], item.station, item.horizon,
      quantity(item.depth), item.currentDepth === undefined ? '—' : quantity(item.currentDepth), item.state,
      row(button('打开', () => show(item)), button('定位', () => {
        if (item.currentDepth !== undefined) locate(item.side, item.station, item.horizon);
      })),
    ]);
    grid.replaceChildren(node('p', records.length + ' 条地质记录', 'muted'),
      table(['类别', '主题', '记录人', '断块', '里程', '层界', '旧深度', '当前深度', '依据状态', '操作'], records));
  }

  function keep(proposed: FieldNote[]): void {
    notes = proposed;
    try {
      localStorage.setItem(storageKey, writeNotes(notes));
      stored.textContent = '记录已保存在此浏览器。';
    } catch {
      stored.textContent = '浏览器未保存。可下载记录文件保留当前内容。';
    }
    refresh();
  }

  function save(): void {
    const item = newNote(get(), { title: title.value, author: author.value, text: body.value,
      category: category.value as NoteKind, horizon: horizon.value, side: side.value as Side,
      station: selected?.station ?? numericInput() }, selected);
    if (!selected && notes.length >= 2000) throw new Error('本地最多记录 2000 条。');
    keep(selected ? notes.map(note => note.id === selected?.id ? item : note) : [...notes, item]);
    show(notesFor(get(), [item])[0]);
    status.textContent = '已写入地质记录。';
  }

  function numericInput(): number {
    if (!station.value) throw new Error('请选择控制站。');
    return Number(station.value);
  }

  const file = input('', 'file');
  file.accept = '.json,application/json';
  file.addEventListener('change', guarded(status, async () => {
    const round = ++revision;
    const source = file.files?.[0];
    if (!source) return;
    if (source.size > 6 * 1024 * 1024) throw new Error('请选择不超过 6 MiB 的标注文件。');
    const imported = parseNotes(await source.text());
    if (round !== revision) return;
    const result = mergeNotes(notes, imported);
    keep(result.rows);
    show();
    status.textContent = '已导入 ' + result.additions + ' 条。' +
      (result.conflicts.length ? '保留本稿的冲突条目：' + result.conflicts.join('、') : '');
    file.value = '';
  }));
  side.addEventListener('change', positions);
  selection.addEventListener('change', refresh);
  find.addEventListener('input', refresh);

  function exportNotify(): void {
    const current = notesFor(get(), notes, find.value, selection.value);
    const keys = ['编号', '类别', '主题', '人', '断块', '里程', '层界', '深度', '当前深度', '状态', '记录'];
    const values = current.map(value => [value.id, value.category, value.title, value.author, sideNames[value.side],
      value.station, value.horizon, value.depth, value.currentDepth, value.state, value.text]);
    download('strata-notes.csv', csv(keys, values), 'text/csv;charset=utf-8');
  }

  show();
  refresh();
  return panel('地质记录簿', row(labelled('类别', selection), labelled('查找说明', find),
    button('刷新位置核对', refresh), button('导出列表 CSV', exportNotify)), grid,
    panel('记录编辑', formTitle, description,
      row(labelled('主题', title), labelled('记录人', author), labelled('类别', category)),
      row(labelled('断块', side), labelled('控制站', station), labelled('目标层界', horizon)), labelled('说明', body),
      row(button('保存记录', guarded(status, save)), button('新建记录', () => show()),
        button('删除这条记录', guarded(status, () => {
          if (!selected) throw new Error('请打开要移除的记录。');
          if (confirm('删除“' + selected.title + '”？')) {
            keep(notes.filter(item => item.id !== selected?.id));
            show();
          }
        })))),
    row(button('下载记录文件', () => download('strata-notes.json', writeNotes(notes), 'application/json')),
      labelled('并入现有记录', file)), stored, status);
}
