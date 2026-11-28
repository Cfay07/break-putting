import { describe, expect, it } from 'vitest';
import { byMonth, holesWithoutThree, shortHoled } from './runs';
import { DEFAULT_BASELINE, type Putt, type Round } from './types';

const putts = (n: number, d = 10): Putt[] => Array.from({ length: n }, (_, i) => ({ d, made: i === n - 1 }) as Putt);

/** Nine holes of two putts, with a three-putt on the hole asked for. */
function round(id: string, date: string, threeOn?: number, putterId = 'p'): Round {
  return {
    id,
    label: id,
    date,
    putterId,
    holeCount: 9,
    finished: true,
    score: 36,
    holes: Array.from({ length: 9 }, (_, i) => {
      const n = threeOn === i + 1 ? 3 : 2;
      return { hole: i + 1, par: 4, strokes: 2 + n, putts: putts(n) };
    }),
  } as unknown as Round;
}

describe('runs across rounds', () => {
  it('carries holes without a three-putt from one round into the next', () => {
    // Three-putt on the 7th of the first round: 2 holes after it, then all 9 of the second.
    const run = holesWithoutThree([round('b', '2026-10-02'), round('a', '2026-10-01', 7)]);
    expect(run.current).toBe(11);
    expect(run.since?.id).toBe('a');
    expect(run.best).toBe(11);
  });

  it('counts short putts from 3 to 5 ft only, so tap-ins do not pad the run', () => {
    const r = round('a', '2026-10-01');
    r.holes[0].putts = [{ d: 4, made: true } as Putt];
    r.holes[1].putts = [{ d: 20, made: false } as Putt, { d: 1, made: true } as Putt];
    r.holes[2].putts = [{ d: 5, made: false } as Putt, { d: 1, made: true } as Putt];
    expect(shortHoled([r])).toMatchObject({ current: 0, best: 1 });
  });
});

describe('by month', () => {
  it('scales nines to 18 and notes the month a new putter came in', () => {
    const months = byMonth([round('a', '2026-09-10'), round('b', '2026-10-02', undefined, 'q')], DEFAULT_BASELINE);
    expect(months.map((m) => m.key)).toEqual(['2026-10', '2026-09']);
    expect(months[0].score).toBe(72);
    expect(months[0].switched).toEqual({ putterId: 'q', date: '2026-10-02' });
    expect(months[1].switched).toBeNull();
  });
});
