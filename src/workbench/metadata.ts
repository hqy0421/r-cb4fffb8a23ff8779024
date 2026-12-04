import type { Section } from '../model/section.js';
import { describeHorizon, describeUnit, palette, retitle } from '../model/metadata.js';
import type { SectionSource } from './inspection.js';
import { button, choose, guarded, input, labelled, message, node, panel, refill, row } from './widgets.js';

const palettes = [
  { title: '浅色地层', colors: ['#ddad73', '#98bfb2', '#a6afca', '#ddbe95', '#bfa6bc', '#83b6c2'] },
  { title: '高对比', colors: ['#f0b55b', '#73b79e', '#7e8ec4', '#e48d81', '#9c9b73', '#75b8ca'] },
  { title: '浅灰阶', colors: ['#ececec', '#d2d2d2', '#b7b7b7', '#9b9b9b', '#818181', '#666666'] },
];

export function metadataView(get: SectionSource, commit: (section: Section) => void): HTMLElement {
  const title = input(get().title);
  title.maxLength = 110;
  const unit = choose([]);
  const unitName = input('');
  unitName.maxLength = 55;
  const color = input('#000000', 'color');
  const horizon = choose([]);
  const horizonName = input('');
  horizonName.maxLength = 55;
  const theme = choose(palettes.map((item, index) => [String(index), item.title]));
  const status = message();
  const swatches = node('div', '', 'theme-samples');

  function showUnit(): void {
    const found = get().units.find(item => item.id === unit.value);
    if (!found) return;
    unitName.value = found.label;
    color.value = found.color;
  }
  function showHorizon(): void {
    horizonName.value = get().horizons.find(item => item.id === horizon.value)?.label ?? '';
  }
  function showTheme(): void {
    const scheme = palettes[Number(theme.value)];
    swatches.replaceChildren(...get().units.map((item, index) => {
      const sample = node('span', item.label);
      sample.style.borderColor = scheme.colors[index % scheme.colors.length];
      return sample;
    }));
  }
  function refresh(): void {
    const section = get();
    title.value = section.title;
    refill(unit, section.units.map(item => [item.id, item.label]));
    refill(horizon, section.horizons.map(item => [item.id, item.label]));
    showUnit();
    showHorizon();
    showTheme();
  }
  function apply(next: Section): void {
    commit(next);
    refresh();
    status.textContent = '已更新当前剖面。可撤销或随快照交接。';
  }
  unit.addEventListener('change', showUnit);
  horizon.addEventListener('change', showHorizon);
  theme.addEventListener('change', showTheme);
  refresh();
  return panel('名称与图例',
    row(labelled('剖面名称', title), button('应用名称', guarded(status, () => apply(retitle(get(), title.value))))),
    row(labelled('层体', unit), labelled('显示名称', unitName), labelled('填充颜色', color),
      button('更新层体图例', guarded(status, () => apply(describeUnit(get(), unit.value, unitName.value, color.value))))),
    row(labelled('层界', horizon), labelled('显示名称', horizonName),
      button('更新层界名称', guarded(status, () => apply(describeHorizon(get(), horizon.value, horizonName.value))))),
    row(labelled('配色方案', theme), button('采用配色', guarded(status, () => {
      const scheme = palettes[Number(theme.value)];
      const section = get();
      const colors = Object.fromEntries(section.units.map((item,index) => [item.id, scheme.colors[index % scheme.colors.length]]));
      apply(palette(section, colors));
    }))), swatches, button('读取当前图例', refresh), status);
}
