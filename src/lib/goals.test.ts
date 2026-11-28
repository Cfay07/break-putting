import { describe, expect, it } from 'vitest';
import { goalTitle, readGoal } from './goals';
import { DEFAULT_BASELINE, type Putt, type Round } from './types';

const now = Date.parse('2026-11-27T12:00:00Z');

/** Nine holes, each a first putt from `d` that is made or missed, then a tap-in. */
function round(date: string, d: number, makes: number, threeOn = 0): Round {
  return {
    id: date,
    label: date,
    date,
    putterId: 'p',
    holeCount: 9,
    finished: true,
    holes: Array.from({ length: 9 }, (_, i) => {
      const putts: Putt[] =
        i < makes
          ? [{ d, made: true } as Putt]
          : i < makes + threeOn
            ? ([{ d, made: false }, { d: 4, made: false }, { d: 1, made: true }] as Putt[])
            : ([{ d, made: false }, { d: 1, made: true }] as Putt[]);
      return { hole: i + 1, par: 4, strokes: 2 + putts.length, putts };
    }),
  } as unknown as Round;
}

describe('goals', () => {
  it('names a make goal the way a player would say it', () => {
    expect(goalTitle({ id: 'g', kind: 'make', from: 6, to: 10, target: 0.5 })).toBe('Hole half from 6 to 10 ft');
    expect(goalTitle({ id: 'g', kind: 'threes', max: 1 })).toBe('Under 1 three-putt a round');
  });

  it('says how many more makes would have met a make goal', () => {
    const r = readGoal({ id: 'g', kind: 'make', from: 6, to: 10, target: 0.5 }, [round('2026-11-20', 8, 3)], DEFAULT_BASELINE, now);
    expect(r).toMatchObject({ value: '33%', met: false });
    expect(r.sub).toBe('3 of 9. 2 more makes on the same putts would have done it.');
  });

  it('reads three-putts per 18 and meets the goal under the line', () => {
    const r = readGoal({ id: 'g', kind: 'threes', max: 1 }, [round('2026-11-20', 30, 0, 1), round('2026-11-21', 30, 0)], DEFAULT_BASELINE, now);
    expect(r.value).toBe('1.0');
    expect(r.met).toBe(false);
  });

  it('judges the gained goal on the last 30 days only', () => {
    const r = readGoal({ id: 'g', kind: 'gained' }, [round('2026-09-01', 8, 9)], DEFAULT_BASELINE, now);
    expect(r).toMatchObject({ value: null, met: false });
  });
});
