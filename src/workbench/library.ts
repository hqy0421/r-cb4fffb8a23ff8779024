import type { Document } from '../editor/session.js';
import { localCopies, newCopy, persistCopies, readCopies, searchCopies, writeCopies } from '../editor/library.js';
import type { SavedSheet } from '../editor/library.js';
import { describeRelease } from '../release/json-review.js';
import { readSnapshot } from '../release/package.js';
import { quantity } from '../release/tables.js';
import { button, download, facts, guarded, input, labelled, message, node, panel, row, table } from './widgets.js';

export function copiesView(get: () => Document, open: (document: Document) => void): HTMLElement {
  let copies: SavedSheet[] = [];
  const status = message();
  try {
    copies = localCopies();
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : String(error);
  }
  const search = input('', 'search');
  const name = input('');
  name.maxLength = 100;
  const remark = input('');
  remark.maxLength = 450;
  const source = input('', 'file');
  source.accept = '.json,application/json';
  const list = node('div');
  const contents = node('div');
  let lastRead = 0;

  function update(next: SavedSheet[]): void {
    copies = next;
    render();
    try {
      persistCopies(next);
      status.textContent = '浏览器已保存 ' + next.length + ' 份收藏。';
    } catch {
      status.textContent = '浏览器的存储不可用。请下载收藏 JSON 保存当前资料。';
    }
  }

  function view(item: SavedSheet): void {
    const snapshot = readSnapshot(item.snapshot);
    const record = describeRelease(snapshot);
    contents.replaceChildren(facts([['收藏', item.name], ['剖面', record.title], ['保存于', item.saved],
      ['说明', item.remark], ['垂向错距', record.fault.throw + ' m'], ['总截面积', quantity(record.area) + ' m²']]),
    row(button('载入主编辑区', guarded(status, () => {
      open(snapshot);
      status.textContent = '已从收藏打开剖面。';
    })), button('下载此快照', () => {
      download('section-copy.json', item.snapshot, 'application/json');
    }), button('从收藏移除', guarded(status, () => {
      if (!confirm('从本地收藏移除“' + item.name + '”？')) return;
      update(copies.filter(row => row.key !== item.key));
      contents.replaceChildren();
    }))));
  }
  function render(): void {
    const rows = searchCopies(copies, search.value);
    list.replaceChildren(table(['收藏', '剖面', '保存时间', '查看'],
      rows.map(item => [item.name, readSnapshot(item.snapshot).section.title, item.saved,
        button('查看收藏', () => view(item))])));
  }

  source.addEventListener('change', guarded(status, async () => {
    const id = ++lastRead;
    const file = source.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) throw new Error('收藏文件不能超过 10 MiB。');
    const restored = readCopies(await file.text());
    if (lastRead !== id) return;
    const entries = new Map(copies.map(item => [item.key, item]));
    for (const item of restored) {
      if (entries.has(item.key)) continue;
      entries.set(item.key, item);
    }
    if (entries.size > 35) throw new Error('本机最多保留 35 份收藏。');
    update([...entries.values()]);
    source.value = '';
  }));
  search.addEventListener('input', render);
  render();
  return panel('本机剖面收藏',
    row(labelled('收藏名', name), labelled('备注', remark), button('收藏当前稿', guarded(status, () => {
      if (copies.length >= 35) throw new Error('本机最多保留 35 份收藏。');
      update([...copies, newCopy(name.value, remark.value, get())]);
      name.value = remark.value = '';
    }))),
    row(labelled('查找收藏', search), button('下载收藏 JSON', () =>
      download('section-library.json', writeCopies(copies), 'application/json')), labelled('导入收藏 JSON', source)),
    list, contents, status);
}
