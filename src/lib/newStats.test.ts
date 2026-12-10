import { describe, expect, it } from 'vitest';
import { lagSpread, lagsOf } from './lagStory';
import { MIN_OVERCORRECT, overcorrectOf, overcorrectStory } from './overcorrect';
import { formAfterBad, formByLength, formByLengthStory, formByNine, formByPressure } from './formStats';
import { roundXpRange, tourOnePutt } from './xp';
import { fitMakeModel } from './makeability';
import { expectedPutts } from './sg';
import { DEFAULT_BASELINE, type Hole, type Putt, type Round } from './types';

function mkRound(id: string, holes: Hole[], extra: Partial<Round> = {}): Round {
  return {
    id,
    label: 'Test Course',
    date: '2026-11-10',
    course: 'Test Course',
    putterId: 'p1',
    holeCount: holes.length,
    holes,
    finished: true,
    ...extra,
  };
}

describe('lagSpread', () => {
  it('finds the 1-in-10 leave, the inside-3 count and the short vs long split', () => {
    const leaves: [number, 'short' | 'long' | 'good'][] = [
      [1, 'good'],
      [1, 'short'],
      [2, 'short'],
      [3, 'short'],
      [3, 'short'],
      [4, 'short'],
      [4, 'long'],
      [5, 'long'],
      [6, 'long'],
      [9, 'long'],
      [12, 'long'],
    ];
    const holes: Hole[] = leaves.map(([leave, speed], i) => ({
      hole: i + 1,
      putts: [
        { d: 35, made: false, speed },
        { d: leave, made: true },
      ],
    }));
    const spread = lagSpread(lagsOf([mkRound('r1', holes)]))!;
    expect(spread.total).toBe(11);
    expect(spread.p90).toBe(9);
    expect(spread.inside3).toBe(5);
    expect(spread.over5).toBe(3);
    expect(spread.short?.n).toBe(5);
    expect(spread.long?.median).toBe(6);
    // Five a side is enough to show the split, not to say which side does the damage.
    expect(spread.damage).toBeNull();
  });

  it('names the side doing the damage only once both sides have ten lags and the gap holds up', () => {
    const holes: Hole[] = [];
    for (let i = 0; i < 12; i++) holes.push({ hole: i + 1, putts: [{ d: 40, made: false, speed: 'long' }, { d: i < 8 ? 8 : 3, made: true }] });
    for (let i = 0; i < 12; i++) holes.push({ hole: i + 13, putts: [{ d: 40, made: false, speed: 'short' }, { d: i < 1 ? 7 : 2, made: true }] });
    const spread = lagSpread(lagsOf([mkRound('r1', holes)]))!;
    expect(spread.damage).toEqual({ side: 'long', clear: true });
  });
});

describe('tour putting model', () => {
  it('matches the numbers Broadie reports from ShotLink', () => {
    expect(tourOnePutt(8)).toBeCloseTo(0.5, 1);
    expect(Math.abs(tourOnePutt(16) - 0.2)).toBeLessThan(0.03);
    // Three-putts are what is left once the hole averages the expected-putts table.
    const threeAt40 = expectedPutts(DEFAULT_BASELINE, 40) - 2 + tourOnePutt(40);
    expect(Math.abs(threeAt40 - 0.1)).toBeLessThan(0.02);
    const threeAt16 = expectedPutts(DEFAULT_BASELINE, 16) - 2 + tourOnePutt(16);
    expect(threeAt16).toBeLessThan(0.02);
  });

  it('puts the normal-day band around expected putts', () => {
    const holes: Hole[] = Array.from({ length: 18 }, (_, i) => ({
      hole: i + 1,
      putts: [
        { d: i % 3 === 0 ? 6 : i % 3 === 1 ? 15 : 32, made: false },
        { d: 2, made: true },
      ],
    }));
    const range = roundXpRange(holes, fitMakeModel([]), DEFAULT_BASELINE)!;
    expect(range.low).toBeLessThan(range.expected);
    expect(range.high).toBeGreaterThan(range.expected);
    expect(range.high - range.low).toBeGreaterThanOrEqual(2);
  });

  it('collapses to a point when every putt is a tap-in', () => {
    const holes: Hole[] = Array.from({ length: 18 }, (_, i) => ({ hole: i + 1, putts: [{ d: 1, made: true }] }));
    const range = roundXpRange(holes, fitMakeModel([]), DEFAULT_BASELINE)!;
    expect(range.low).toBe(18);
    expect(range.high).toBe(18);
  });
});

describe('overcorrectOf', () => {
  const pairRound = (id: string, n: number, first: Partial<Putt>, next: Partial<Putt>) =>
    mkRound(
      id,
      Array.from({ length: n * 2 }, (_, i) => ({
        hole: i + 1,
        putts: [{ d: 18, made: false, ...(i % 2 === 0 ? first : next) }, { d: 2, made: true }],
      })),
      { holeCount: n * 2 },
    );

  it('counts the next green after a long or low miss, whether or not the comebacker dropped', () => {
    const o = overcorrectOf([pairRound('r1', 9, { speed: 'long', missSide: 'low' }, { speed: 'short', missSide: 'high' })]);
    expect(o.speed.after).toEqual({ hits: 9, n: 9 });
    expect(o.brk.after).toEqual({ hits: 9, n: 9 });
    expect(o.speed.ready).toBe(false);
    expect(overcorrectStory(o)).toBeNull();
  });

  it('calls it only once both sides have enough pairs and the gap clears the test', () => {
    const rounds = [
      ...Array.from({ length: 3 }, (_, k) => pairRound(`a${k}`, 9, { speed: 'long' }, { speed: 'short' })),
      ...Array.from({ length: 3 }, (_, k) => pairRound(`b${k}`, 9, { speed: 'good' }, { speed: 'long' })),
    ];
    const o = overcorrectOf(rounds);
    expect(o.speed.after.n).toBeGreaterThanOrEqual(MIN_OVERCORRECT);
    expect(o.speed.other.n).toBeGreaterThanOrEqual(MIN_OVERCORRECT);
    expect(o.speed.verdict).toBe('clear');
    expect(overcorrectStory(o)).toMatch(/^You overcorrect your speed/);
  });
});

describe('formStats', () => {
  const putt = (d: number, fault?: Partial<Putt>): Putt => ({ d, made: false, executionAssessed: true, ...fault });

  it('splits Form by length with what goes wrong there, gated at 20 putts', () => {
    const r = mkRound(
      'r1',
      Array.from({ length: 18 }, (_, i) => ({
        hole: i + 1,
        putts: [
          putt(i < 9 ? 8 : 24, i % 4 === 0 ? (i < 9 ? { push: true } : { decel: true }) : undefined),
          putt(i < 9 ? 7 : 22),
          putt(i < 9 ? 6 : 25),
        ],
      })),
    );
    const lens = formByLength([r]);
    expect(lens.find((x) => x.key === 'short')?.ready).toBe(true);
    expect(lens.find((x) => x.key === 'short')?.miss?.title).toBe('Off line');
    expect(lens.find((x) => x.key === 'long')?.miss?.title).toBe('Pace');
    expect(formByLengthStory(lens)?.text).toBe(
      'Your stroke is just as clean at every length. The miss changes: off line inside 10 feet, pace past 20 feet.',
    );

    const nines = formByNine([r]);
    expect(nines.ready).toBe(true);
    expect(nines.a.judged).toBe(27);

    expect(formByPressure([r]).ready).toBe(false);
    expect(formAfterBad([r]).afterFault.n).toBe(5);
  });

  it('leaves nine-hole rounds out of front vs back', () => {
    const nine = mkRound('n', Array.from({ length: 9 }, (_, i) => ({ hole: i + 1, putts: [putt(8), putt(6)] })));
    expect(formByNine([nine]).a.judged).toBe(0);
  });
});
