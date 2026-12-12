import { expectedPutts } from './sg';
import { DEFAULT_BASELINE, type Round } from './types';

export type BaselinePresetKey = 'tour' | 'college' | 'five';

export interface BaselinePreset {
  key: BaselinePresetKey;
  label: string;
  short: string;
  note: string;
  table: [number, number][];
}

export const SCRATCH_BASELINE: [number, number][] = [
  [1, 1.0],
  [2, 1.02],
  [3, 1.08],
  [4, 1.19],
  [5, 1.31],
  [6, 1.43],
  [7, 1.51],
  [8, 1.59],
  [9, 1.65],
  [10, 1.7],
  [12, 1.78],
  [15, 1.86],
  [20, 1.94],
  [25, 2.01],
  [30, 2.06],
  [35, 2.11],
  [40, 2.16],
  [50, 2.25],
  [60, 2.34],
];

export const FIVE_HCP_BASELINE: [number, number][] = [
  [1, 1.0],
  [2, 1.03],
  [3, 1.11],
  [4, 1.24],
  [5, 1.37],
  [6, 1.49],
  [7, 1.58],
  [8, 1.66],
  [9, 1.72],
  [10, 1.77],
  [12, 1.85],
  [15, 1.92],
  [20, 2.0],
  [25, 2.08],
  [30, 2.14],
  [35, 2.2],
  [40, 2.26],
  [50, 2.36],
  [60, 2.46],
];

export const BASELINE_PRESETS: BaselinePreset[] = [
  {
    key: 'tour',
    label: 'PGA Tour',
    short: 'tour',
    note: 'ShotLink PGA Tour expected putts. Best benchmark for scratch/+ players.',
    table: DEFAULT_BASELINE,
  },
  {
    key: 'college',
    label: 'Scratch / College',
    short: 'college',
    note: 'Scratch & varsity collegiate benchmark (~1.8 putts/round softer than Tour).',
    table: SCRATCH_BASELINE,
  },
  {
    key: 'five',
    label: '5 Handicap',
    short: '5 hcp',
    note: 'Competitive 5-handicap benchmark (~3.0 putts/round softer than Tour).',
    table: FIVE_HCP_BASELINE,
  },
];

function sameTable(a: [number, number][], b: [number, number][]): boolean {
  return a.length === b.length && a.every(([d, v], i) => b[i][0] === d && Math.abs(b[i][1] - v) < 0.005);
}

export function detectBaselinePreset(table: [number, number][]): BaselinePresetKey | 'custom' {
  for (const p of BASELINE_PRESETS) {
    if (sameTable(table, p.table)) return p.key;
  }
  return 'custom';
}

export function baselineShortName(table: [number, number][]): string {
  const k = detectBaselinePreset(table);
  if (k === 'custom') return 'baseline';
  return BASELINE_PRESETS.find((p) => p.key === k)!.short;
}

export function baselineFullName(table: [number, number][]): string {
  const k = detectBaselinePreset(table);
  if (k === 'custom') return 'My baseline';
  return BASELINE_PRESETS.find((p) => p.key === k)!.label;
}

/**
 * Fits a smooth, strictly non-decreasing personal expected-putts table ("My usual") from your
 * finished non-practice rounds by scaling the Scratch curve by your actual average strokes-per-putt
 * offset in short, mid, and lag bands. Needs at least 5 rounds.
 */
export function fitPersonalBaseline(rounds: Round[]): [number, number][] | null {
  const valid = rounds.filter((r) => r.finished && !r.practice && !(r as { deleted?: boolean }).deleted);
  if (valid.length < 5) return null;

  const samples: { d: number; took: number }[] = [];
  for (const r of valid) {
    for (const h of r.holes) {
      if (!h.putts.length || !h.putts[h.putts.length - 1].made) continue;
      h.putts.forEach((p, idx) => {
        samples.push({ d: p.d, took: h.putts.length - idx });
      });
    }
  }
  if (samples.length < 45) return null;

  const bandOffset = (lo: number, hi: number) => {
    const inBand = samples.filter((s) => s.d >= lo && s.d <= hi);
    if (inBand.length < 10) return 0;
    const diff = inBand.reduce((acc, s) => acc + (s.took - expectedPutts(SCRATCH_BASELINE, s.d)), 0) / inBand.length;
    return Math.max(-0.25, Math.min(0.45, diff));
  };

  const offShort = bandOffset(3, 7);
  const offMid = bandOffset(8, 20);
  const offLag = bandOffset(21, 90);

  let prev = 1.0;
  return SCRATCH_BASELINE.map(([d, base]) => {
    if (d <= 2) {
      prev = Math.max(prev, base);
      return [d, prev];
    }
    const w = d <= 7 ? offShort : d <= 20 ? offMid : offLag;
    const raw = Math.round(Math.max(1.01, base + w) * 100) / 100;
    prev = Math.max(prev, raw);
    return [d, prev];
  });
}
