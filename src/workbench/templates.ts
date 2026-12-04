import type { Document } from '../editor/session.js';
import { templates, templateDocument } from '../editor/templates.js';
import { describeRelease } from '../release/json-review.js';
import { writeSnapshot } from '../release/package.js';
import { artwork, projection, width } from '../scene/profile.js';
import { button, choose, download, facts, guarded, labelled, message, node, panel, row } from './widgets.js';

export function samplesView(open: (project: Document) => void): HTMLElement {
  const select = choose(templates.map(item => [item.key, item.title]));
  const summary = node('div');
  const graph = node('div', '', 'template-figure');
  const status = message();
  function view() {
    const doc = templateDocument(select.value);
    const record = describeRelease(doc);
    const description = templates.find(item => item.key === select.value)?.detail ?? '';
    summary.replaceChildren(node('p', description, 'muted'), facts([
      ['剖面', record.title], ['范围', record.extent.first + '–' + record.extent.last + ' m'],
      ['断层错距', record.fault.throw + ' m'], ['层体', record.units], ['两块实测站', record.stations.west + ' / ' + record.stations.east],
    ]));
    const { section, exaggeration } = doc;
    const p = projection(section, exaggeration);
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 ' + width + ' ' + p.height);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', record.title);
    svg.innerHTML = artwork(section, exaggeration);
    graph.replaceChildren(svg);
  }
  select.addEventListener('change', guarded(status, view));
  view();
  return panel('合成样例剖面', row(labelled('样例', select), button('载入样例编辑', guarded(status, () => {
    open(templateDocument(select.value));
    status.textContent = '样例已在主编辑区打开。';
  })), button('下载样例 JSON', guarded(status, () => {
    download(select.value + '.json', writeSnapshot(templateDocument(select.value)), 'application/json');
  }))), summary, graph, status);
}
