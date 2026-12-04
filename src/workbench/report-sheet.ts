import type { Document } from '../editor/session.js';
import { sheet, sheetHtml } from '../release/report-sheet.js';
import { button, download, guarded, input, labelled, message, node, panel, row } from './widgets.js';

export function paperView(get: () => Document): HTMLElement {
  const title = input('');
  title.placeholder = '沿用剖面标题';
  title.maxLength = 130;
  const author = input('');
  author.maxLength = 100;
  const comments = node('textarea');
  comments.rows = 4;
  comments.maxLength = 1800;
  const layers = input('', 'checkbox'), facts = input('', 'checkbox'), face = input('', 'checkbox');
  layers.checked = facts.checked = face.checked = true;
  const browser = node('iframe', '', 'paper-preview');
  browser.setAttribute('sandbox', '');
  browser.title = '本地出图预览';
  const status = message();
  const draft = () => sheet(get(), { subject: title.value, author: author.value, comments: comments.value,
    layers: layers.checked, facts: facts.checked, face: face.checked });
  const render = () => { browser.srcdoc = sheetHtml(draft()); };
  render();
  return panel('剖面说明页', row(labelled('图名', title), labelled('制图人', author)), labelled('图注', comments),
    row(labelled('层体图例', layers), labelled('测绘口径', facts), labelled('断层记录', face)),
    row(button('刷新说明页', guarded(status, render)), button('下载 HTML 说明页', guarded(status, () => {
      const output = draft();
      download('section-report.html', sheetHtml(output), 'text/html;charset=utf-8');
      status.textContent = '已下载可独立查看的剖面说明页。';
    }))), browser, status);
}
