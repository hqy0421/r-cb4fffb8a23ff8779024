import type { Document } from '../editor/session.js';
import type { Section, Side } from '../model/section.js';
import { boreholeView } from './boreholes.js';
import { fileReportView } from './file-report.js';
import { fieldbookView } from './fieldbook.js';
import { metricsView, stationView, warningsView } from './inspection.js';
import type { SectionSource } from './inspection.js';
import { measureView } from './measure-view.js';
import { copiesView } from './library.js';
import { contactMatrixView } from './contact-matrix.js';
import { horizonChartView } from './horizon-chart.js';
import { intervalReportView } from './interval-report.js';
import { traverseView } from './traverse.js';
import { paperView } from './report-sheet.js';
import { metadataView } from './metadata.js';
import { sectionSliceView } from './slices.js';
import { samplesView } from './templates.js';
import { surveyView } from './survey.js';
import { button, node, row } from './widgets.js';

export type Locate = (side: Side, station: number, horizon?: string) => void;

export function newAnalysis(root: HTMLElement, get: SectionSource, locate: Locate, commit: (value: Section) => void,
  openDocument: (value: Document) => void, getDocument: () => Document) {
  const controls = row();
  const content = node('div');
  const header = node('h2', '剖面分析与记录');
  const pages: Array<[string, () => HTMLElement]> = [
    ['站点记录', () => stationView(get, locate)],
    ['剖面统计', () => metricsView(get)],
    ['剖面量测', () => measureView(get)],
    ['解释提示', () => warningsView(get, locate)],
    ['名称与图例', () => metadataView(get, commit)],
    ['地质记录簿', () => fieldbookView(get, locate)],
    ['现场高程', () => surveyView(get, locate)],
    ['钻孔', () => boreholeView(get, locate)],
    ['快照检查', () => fileReportView()],
    ['剖面切线', () => sectionSliceView(get, locate)],
    ['样例剖面', () => samplesView(openDocument)],
    ['说明页', () => paperView(getDocument)],
    ['本机收藏', () => copiesView(getDocument, openDocument)],
    ['区段统计', () => intervalReportView(get)],
    ['层界取样', () => traverseView(get, locate)],
    ['接触矩阵', () => contactMatrixView(get)],
    ['层界曲线', () => horizonChartView(get, locate)],
  ];
  const created = new Map<number, HTMLElement>();
  function open(index: number) {
    let view = created.get(index);
    if (!view) {
      view = pages[index][1]();
      created.set(index, view);
    }
    content.replaceChildren(view);
    for (const [offset, action] of Array.from(controls.children).entries()) {
      action.setAttribute('aria-pressed', String(index === offset));
    }
  }
  controls.replaceChildren(...pages.map(([title], index) => button(title, () => open(index))));
  root.replaceChildren(header, controls, content);
  open(0);
}
