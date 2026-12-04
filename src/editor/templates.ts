import { syntheticSection } from '../model/section.js';
import type { Section } from '../model/section.js';
import { topologyIssue } from '../topology/contacts.js';

export type Template = {
  key: string;
  title: string;
  detail: string;
  scale: number;
  section: () => Section;
};

function dune(): Section {
  const section = syntheticSection();
  section.title = '东滩砂丘合成线';
  section.reference = { station: 240, elevation: 48 };
  section.stations = { west: [0, 70, 150, 245], east: [245, 310, 395, 510] };
  section.fault = { station: 245, throw: 12 };
  section.horizons = [
    { id: 'surface', label: '地表', depth: { west: [13, 16, 18, 25], east: [37, 36, 31, 29] } },
    { id: 'sand-base', label: '砂丘基底', depth: { west: [38, 48, 63, 62], east: [74, 71, 73, 57] } },
    { id: 'mud-base', label: '潮泥底界', depth: { west: [89, 89, 101, 97], east: [109, 111, 103, 98] } },
    { id: 'base', label: '剖面下界', depth: { west: [132, 135, 139, 136], east: [148, 150, 142, 139] } },
  ];
  section.units = [
    { id: 'dune', label: '风成砂', color: '#ebc779' },
    { id: 'mud', label: '潮滩泥', color: '#8dab9c' },
    { id: 'shale', label: '基岩', color: '#6d93a8' },
  ];
  return section;
}

function valley(): Section {
  const section = syntheticSection();
  section.title = '西谷回填区合成线';
  section.reference = { station: 19, elevation: 106 };
  section.stations = { west: [-110, -42, 20, 55], east: [55, 110, 165, 239] };
  section.fault = { station: 55, throw: -9 };
  section.horizons = [
    { id: 'surface', label: '现状顶界', depth: { west: [33, 27, 51, 44], east: [35, 29, 19, 23] } },
    { id: 'fill-base', label: '回填底界', depth: { west: [50, 52, 69, 73], east: [64, 62, 45, 54] } },
    { id: 'gravel-base', label: '砾层底界', depth: { west: [68, 74, 95, 89], east: [80, 83, 76, 69] } },
    { id: 'base', label: '剖面下界', depth: { west: [121, 121, 134, 138], east: [129, 140, 137, 128] } },
  ];
  section.units = [
    { id: 'fill', label: '回填土', color: '#ba855e' },
    { id: 'gravel', label: '河床砾层', color: '#c5b476' },
    { id: 'rock', label: '基岩', color: '#96a7b2' },
  ];
  return section;
}

export const templates: Template[] = [
  { key: 'north-cape', title: '北岬地层对比', detail: '地层具局部起伏，两侧起伏不一致。', scale: 1, section: syntheticSection },
  { key: 'east-dune', title: '东滩砂丘与潮泥', detail: '低海拔、站距不均匀，东侧垂向错距为正。', scale: 0.5, section: dune },
  { key: 'west-valley', title: '西谷回填区', detail: '西段里程包含负值，东侧垂向错距为负。', scale: 1, section: valley },
];

export function templateDocument(key: string) {
  const selected = templates.find(item => item.key === key);
  if (!selected) throw new Error('请选择样例剖面。');
  const section = selected.section();
  const issue = topologyIssue(section);
  if (issue) throw new Error(issue);
  return { section, exaggeration: selected.scale };
}
