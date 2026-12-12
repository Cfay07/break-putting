import { describe, expect, it } from 'vitest';
import { baselineShortName, detectBaselinePreset, fitPersonalBaseline, FIVE_HCP_BASELINE, SCRATCH_BASELINE } from './baselines';
import { DEFAULT_BASELINE, type Round } from './types';
import { commitSplitHighlight, expectedFirstMakes, formVsMakesLine } from './xMakes';

function mockRound(id: string, puttsPerHole = 2): Round {
  return {
    id,
    label: id,
    date: '2026-11-10',
    putterId: 'p1',
    holeCount: 9,
    finished: true,
    holes: Array.from({ length: 9 }, (_, i) => ({
      hole: i + 1,
      par: 4,
      putts:
        puttsPerHole === 1
          ? [{ d: 8, made: true }]
          : [
              { d: 15, made: false },
              { d: 2, made: true },
            ],
    })),
  } as Round;
}

describe('baselines & xMakes', () => {
  it('detects tour, college, and 5-hcp presets', () => {
    expect(detectBaselinePreset(DEFAULT_BASELINE)).toBe('tour');
    expect(baselineShortName(SCRATCH_BASELINE)).toBe('college');
    expect(baselineShortName(FIVE_HCP_BASELINE)).toBe('5 hcp');
  });

  it('fits a monotonic personal baseline once 5+ rounds exist', () => {
    const rs = Array.from({ length: 6 }, (_, i) => mockRound(`r${i}`, 2));
    const table = fitPersonalBaseline(rs);
    expect(table).not.toBeNull();
    for (let i = 1; i < table!.length; i++) {
      expect(table![i][1]).toBeGreaterThanOrEqual(table![i - 1][1]);
    }
  });

  it('computes expected first-putt makes and 4-quadrant Form diagnosis', () => {
    const r = mockRound('r1', 2);
    const xm = expectedFirstMakes(r, DEFAULT_BASELINE)!;
    expect(xm.made).toBe(0);
    expect(xm.attempts).toBe(9);
    expect(xm.expected).toBeGreaterThan(1.5);
    expect(formVsMakesLine(7.2, xm)).toContain("don't touch your stroke");
    expect(formVsMakesLine(4.1, { made: 5, attempts: 9, expected: 3.1, delta: 1.9 })).toContain('got away with one');
  });

  it('surfaces Committed vs Not Committed split when gap >= 35%', () => {
    const r: Round = {
      id: 'sc',
      label: 'Strawberry Creek',
      date: '2026-11-21',
      putterId: 'p1',
      holeCount: 9,
      finished: true,
      holes: [
        { hole: 1, par: 4, putts: [{ d: 8, made: true, uncommitted: false }] },
        { hole: 2, par: 4, putts: [{ d: 6, made: true, uncommitted: false }] },
        { hole: 3, par: 4, putts: [{ d: 10, made: true, uncommitted: false }] },
        { hole: 4, par: 4, putts: [{ d: 12, made: false, uncommitted: false }, { d: 1, made: true }] },
        { hole: 5, par: 4, putts: [{ d: 14, made: false, uncommitted: false }, { d: 1, made: true }] },
        { hole: 6, par: 4, putts: [{ d: 7, made: false, uncommitted: true }, { d: 1, made: true }] },
        { hole: 7, par: 4, putts: [{ d: 6, made: false, uncommitted: true }, { d: 1, made: true }] },
        { hole: 8, par: 4, putts: [{ d: 9, made: false, uncommitted: true }, { d: 1, made: true }] },
        { hole: 9, par: 4, putts: [{ d: 5, made: false, uncommitted: true }, { d: 1, made: true }] },
      ],
    } as Round;
    const split = commitSplitHighlight(r);
    expect(split).toEqual({
      yesMade: 3,
      yesTotal: 5,
      noMade: 0,
      noTotal: 4,
      yesPct: 60,
      noPct: 0,
    });
  });
});
