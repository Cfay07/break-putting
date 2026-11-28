import { describe, expect, it } from 'vitest';
import { holesWithoutThree } from './runs';
import { roundStreaks, streaks } from './streaks';
import { DEFAULT_BASELINE, type Putt, type Round } from './types';

const B = DEFAULT_BASELINE;
const putts = (n: number): Putt[] => Array.from({ length: n }, (_, i) => ({ d: 10, made: i === n - 1 }) as Putt);

/** Nine par 4s, two putts each, with a three-putt on the first hole when asked. */
function round(id: string, date: string, threePutt = false): Round {
  return {
    id,
    label: id,
    date,
    putterId: 'p',
    holeCount: 9,
    finished: true,
    holes: Array.from({ length: 9 }, (_, i) => {
      const n = threePutt && i === 0 ? 3 : 2;
      return { hole: i + 1, par: 4, strokes: 2 + n, putts: putts(n) };
    }),
  } as unknown as Round;
}

describe('streaks', () => {
  const rs = [
    round('a', '2026-10-01'),
    round('b', '2026-10-02'),
    round('c', '2026-10-03', true),
    round('d', '2026-10-04'),
    round('e', '2026-10-05'),
    round('f', '2026-10-06'),
  ];
  const nothree = streaks(rs, B).find((s) => s.key === 'nothree')!;

  it('counts the current run and keeps the best one', () => {
    expect(nothree.current).toBe(3);
    expect(nothree.since?.id).toBe('d');
    expect(nothree.best).toBe(3);
  });

  it('counts holes from the hole that broke the run, the way History does', () => {
    // The three-putt was on the 1st of round c, so its other 8 holes count too.
    expect(nothree.holes.get('f')).toBe(35);
    expect(nothree.holes.get('d')).toBe(17);
    const run = roundStreaks(rs[5], rs, B).find((s) => s.key === 'nothree')!;
    expect(run).toMatchObject({ n: 3, holes: 35, from: '2026-10-03' });
    expect(nothree.holes.get('f')).toBe(holesWithoutThree(rs).current);
  });

  it('orders two rounds on one day by when they were played, not how they are stored', () => {
    const morning = { ...round('am', '2026-10-13'), startedAt: '2026-10-13T13:00:00.000Z' };
    const afternoon = { ...round('pm', '2026-10-13', true), startedAt: '2026-10-13T18:30:00.000Z' };
    const after = round('next', '2026-10-14');
    const run = (stored: Round[]) => streaks(stored, B).find((s) => s.key === 'nothree')!.current;
    expect(run([afternoon, morning, after])).toBe(1);
    expect(run([morning, afternoon, after])).toBe(1);
  });

  it('falls back to when an old round was last saved when it has no start time', () => {
    const first = { ...round('first', '2026-10-13', true), updated: '2026-10-13T18:40:19.159Z' };
    const second = { ...round('second', '2026-10-13'), updated: '2026-10-13T23:12:14.649Z' };
    const run = streaks([second, first], B).find((s) => s.key === 'nothree')!;
    expect(run.current).toBe(1);
    expect(run.since?.id).toBe('second');
  });

  it('skips a round that has nothing to judge, without ending the run', () => {
    const noShort = streaks(rs, B).find((s) => s.key === 'inside3')!;
    expect(noShort.current).toBe(0);
    expect(noShort.best).toBe(0);
  });

  it('names a run on a round from its third round on', () => {
    expect(roundStreaks(rs[5], rs, B).find((s) => s.key === 'nothree')?.n).toBe(3);
    expect(roundStreaks(rs[4], rs, B).find((s) => s.key === 'nothree')).toBeUndefined();
  });
});
