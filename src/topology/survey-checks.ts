import type { Section } from '../model/section.js';
import { depthAt, elevation } from '../model/inspection.js';
import type { Sample } from '../release/survey-reader.js';

export type SurveyResult = Sample & {
  label: string;
  state: '在误差内' | '超出误差' | '层界不在剖面' | '里程不在断块';
  projected?: number;
  residual?: number;
};

export function compareSurvey(section: Section, sample: Sample[]): SurveyResult[] {
  const horizons = new Map(section.horizons.map(item => [item.id, item]));
  return sample.map(row => {
    const horizon = horizons.get(row.horizon);
    if (!horizon) return { ...row, label: row.horizon, state: '层界不在剖面' };
    const stations = section.stations[row.side];
    if (row.station < stations[0] || row.station > stations.at(-1)!) {
      return { ...row, label: horizon.label, state: '里程不在断块' };
    }
    const projected = elevation(section, depthAt(section, horizon, row.side, row.station));
    const residual = row.elevation - projected;
    return { ...row, label: horizon.label, projected, residual,
      state: Math.abs(residual) > row.uncertainty + 1e-8 ? '超出误差' : '在误差内' };
  });
}

export function sampleSummary(rows: SurveyResult[]) {
  const matched = rows.filter(item => item.residual !== undefined);
  const rms = matched.length ? Math.sqrt(matched.reduce((n, item) => n + item.residual! ** 2, 0) / matched.length) : undefined;
  const highest = matched.reduce<SurveyResult | undefined>((prior, item) =>
    !prior || Math.abs(item.residual!) > Math.abs(prior.residual!) ? item : prior, undefined);
  return {
    total: rows.length,
    matched: matched.length,
    outside: rows.filter(item => item.state === '超出误差').length,
    unmatched: rows.length - matched.length,
    rms,
    highest,
  };
}
