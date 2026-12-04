import type { Section, Unit } from './section.js';

function text(value: string, label: string, maximum: number): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maximum) {
    throw new Error(label + '须为 1–' + maximum + ' 字。');
  }
  return value.trim();
}

export function retitle(section: Section, value: string): Section {
  const title = text(value, '剖面名称', 110);
  return title === section.title ? section : { ...section, title };
}

export function describeUnit(section: Section, id: string, label: string, color: string): Section {
  const prior = section.units.find(unit => unit.id === id);
  if (!prior) throw new Error('请选择当前剖面的层体。');
  const name = text(label, '层体名称', 55);
  if (!/^#[0-9a-f]{6}$/i.test(color)) throw new Error('请选择六位 RGB 颜色。');
  if (prior.label === name && prior.color === color) return section;
  const unit: Unit = { ...prior, label: name, color };
  return { ...section, units: section.units.map(item => item === prior ? unit : item) };
}

export function describeHorizon(section: Section, id: string, value: string): Section {
  const prior = section.horizons.find(horizon => horizon.id === id);
  if (!prior) throw new Error('请选择当前剖面的层界。');
  const label = text(value, '层界名称', 55);
  if (prior.label === label) return section;
  return { ...section, horizons: section.horizons.map(item => item === prior ? { ...item, label } : item) };
}

export function palette(section: Section, colors: Record<string, string>): Section {
  if (!section.units.every(unit => /^#[0-9a-f]{6}$/i.test(colors[unit.id]))) {
    throw new Error('每个层体都需要合法的颜色。');
  }
  return { ...section, units: section.units.map(unit => ({ ...unit, color: colors[unit.id] })) };
}
