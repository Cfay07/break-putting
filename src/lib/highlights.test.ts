import { describe, expect, it } from 'vitest';
import { chanceText, hotStretch, roundMoments, shotLine, shotOfTheRound } from './highlights';
import { DEFAULT_BASELINE, type Putt, type Round } from './types';

const p = (d: number, made: boolean) => ({ d, made }) as Putt;
/** A make chance that falls off with distance, close enough to a real player's for ranking. */
const chance = (x: Putt) => Math.max(0.02, Math.min(0.95, 1.3 - 0.45 * Math.log(x.d)));

const round = (holes: { par: number; putts: Putt[]; strokes?: number }[]): Round =>
  ({
    id: 'r',
    date: '2026-11-21',
    holes: holes.map((h, i) => ({ hole: i + 1, par: h.par, strokes: h.strokes ?? 2 + h.putts.length, putts: h.putts })),
  }) as unknown as Round;

const pick = (r: Round, run = { rounds: 0, holes: 0 }) => {
  const ms = roundMoments(r, DEFAULT_BASELINE, chance, run);
  return { ms, shot: shotOfTheRound(ms, r) };
};

describe('shot of the round', () => {
  it('takes the longest odds among putts holed for par or better', () => {
    const r = round([
      { par: 4, putts: [p(14, true)], strokes: 4 },
      { par: 4, putts: [p(10, true)], strokes: 3 },
    ]);
    const { shot } = pick(r);
    expect(shot?.hole).toBe(1);
    expect(shotLine(shot!)).toMatch(/^Par save, 14 ft on 1\. An? \d+% chance$/);
  });

  it('does not let an eagle from five feet beat a hard par save: the approach made that eagle', () => {
    const r = round([
      { par: 5, putts: [p(5, true)], strokes: 3 },
      { par: 4, putts: [p(14, true)], strokes: 4 },
    ]);
    expect(pick(r).shot?.kind).toBe('save');
  });

  it('puts a clutch comebacker that kept a five-round run alive ahead of a birdie', () => {
    const r = round([
      { par: 4, putts: [p(10, true)], strokes: 3 },
      { par: 4, putts: [p(30, false), p(7, true)] },
    ]);
    const kept = pick(r, { rounds: 8, holes: 117 }).shot!;
    expect(kept.kind).toBe('comeback');
    expect(kept.kept).toEqual({ rounds: 8, holes: 117, from: '' });
    expect(shotLine(kept)).toBe('Comeback putt, 7 ft on 2. Sealed the no three-putt run on the last hole');
  });

  it('crowns the save on the last hole over an earlier, slightly harder save of the same run', () => {
    const r = round([
      { par: 4, putts: [p(66, false), p(11, true)] },
      { par: 4, putts: [p(20, false), p(2, true)] },
      { par: 4, putts: [p(38, false), p(10, true)] },
    ]);
    const shot = pick(r, { rounds: 7, holes: 108 }).shot!;
    expect(shot.hole).toBe(3);
    expect(shotLine(shot)).toBe('Comeback putt, 10 ft on 3. Sealed the no three-putt run on the last hole');
  });

  it('does not hand the last hole the crown over a clearly harder save earlier', () => {
    const r = round([
      { par: 4, putts: [p(60, false), p(25, true)] },
      { par: 4, putts: [p(20, false), p(2, true)] },
      { par: 4, putts: [p(30, false), p(7, true)] },
    ]);
    const shot = pick(r, { rounds: 7, holes: 108 }).shot!;
    expect(shot.hole).toBe(1);
    // 108 at the end of the round, so 106 when the putt on the 1st dropped.
    expect(shot.kept?.holes).toBe(106);
  });

  it('gives a three-round run no special weight', () => {
    const r = round([
      { par: 4, putts: [p(16, true)], strokes: 3 },
      { par: 4, putts: [p(30, false), p(7, true)] },
    ]);
    expect(pick(r, { rounds: 3, holes: 45 }).shot?.kind).toBe('birdie');
  });

  it('picks nothing on a round of routine two-putts', () => {
    const r = round(Array.from({ length: 9 }, () => ({ par: 4, putts: [p(20, false), p(2, true)] })));
    expect(pick(r).shot).toBeNull();
  });

  it('crowns a chip-in over any putt', () => {
    const r = round([
      { par: 4, putts: [p(25, true)], strokes: 3 },
      { par: 4, putts: [], strokes: 4 },
    ]);
    expect(pick(r).shot?.kind).toBe('chipin');
  });
});

describe('chance wording', () => {
  it('reads the way the number is said', () => {
    expect(chanceText(0.18)).toBe('An 18% chance');
    expect(chanceText(0.31)).toBe('A 31% chance');
    expect(chanceText(0.08)).toBe('An 8% chance');
  });
});

describe('hot stretch', () => {
  const one = (par: number, strokes: number) => ({ par, putts: [p(4, true)], strokes });
  const two = { par: 4, putts: [p(20, false), p(2, true)] };

  it('finds a birdie run of three or more, even made of short putts', () => {
    const r = round([two, one(4, 3), one(5, 4), one(3, 2), two]);
    expect(hotStretch(r)).toEqual({ kind: 'birdies', from: 2, to: 4, n: 3 });
  });

  it('falls back to four one-putts in a row when there is no birdie run', () => {
    const r = round([one(4, 4), one(4, 4), one(4, 3), one(4, 4), two]);
    expect(hotStretch(r)).toEqual({ kind: 'oneputts', from: 1, to: 4, n: 4 });
  });

  it('says nothing for two birdies and three one-putts', () => {
    const r = round([one(4, 3), one(4, 3), two, one(4, 4), one(4, 4), one(4, 4)]);
    expect(hotStretch(r)).toBeNull();
  });
});
