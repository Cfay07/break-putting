import { describe, expect, test } from 'vitest';
import seedJson from '../../seed/all-rounds-2026.json';
import { bestPuttingRound, buildCompareSide, compareVerdict, holeByHoleDiff } from './compare';
import { courseKey } from './stats';
import { byPlayed, type AppState } from './types';

const seed = seedJson as unknown as AppState;
const rounds = [...seed.rounds].filter((r) => r.finished).sort((a, b) => byPlayed(b, a));

describe('compare', () => {
  test('compares latest round against overall average with band splits', () => {
    const a = buildCompareSide({ kind: 'round', id: rounds[0].id }, rounds, seed.baseline, seed.putters);
    const b = buildCompareSide({ kind: 'avg' }, rounds, seed.baseline, seed.putters);
    expect(a.rounds).toBe(1);
    expect(b.rounds).toBe(rounds.length);
    expect(a.score).toBe(81);
    expect(a.putts).toBe(40);
    expect(a.sg).not.toBeNull();
    expect(b.sg).not.toBeNull();
    const bandSum = Object.values(a.bands).reduce((s, n) => s + n, 0);
    expect(bandSum).toBeCloseTo(a.sg!, 1);
    const verdict = compareVerdict(a, b);
    expect(verdict).toContain('lost');
  });

  test('last5, best, and same-course benchmarks resolve cleanly', () => {
    const best = bestPuttingRound(rounds, seed.baseline)!;
    const bestSide = buildCompareSide({ kind: 'best' }, rounds, seed.baseline, seed.putters);
    expect(bestSide.single?.id).toBe(best.id);

    const last5 = buildCompareSide({ kind: 'last5' }, rounds, seed.baseline, seed.putters);
    expect(last5.rounds).toBe(5);

    const key = courseKey(rounds[0].course ?? '');
    const courseAvg = buildCompareSide({ kind: 'course', key, label: 'Ives Grove' }, rounds, seed.baseline, seed.putters);
    expect(courseAvg.rounds).toBeGreaterThan(1);
  });

  test('holeByHoleDiff returns 18 holes when comparing two rounds at the same course', () => {
    const targetCourse = courseKey(rounds[0].course ?? '');
    const ives = rounds.filter((r) => courseKey(r.course ?? '') === targetCourse);
    expect(ives.length).toBeGreaterThanOrEqual(2);
    const holes = holeByHoleDiff(ives[0], ives[1], seed.baseline);
    expect(holes.length).toBe(18);
    expect(holes[7].hole).toBe(8);
    expect(holes[7].diff).toBeGreaterThan(0);

    const other = rounds.find((r) => courseKey(r.course ?? '') !== targetCourse)!;
    expect(holeByHoleDiff(ives[0], other, seed.baseline)).toEqual([]);
  });
});
