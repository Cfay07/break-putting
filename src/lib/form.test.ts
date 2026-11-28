import { describe, expect, it } from 'vitest';
import { formBand, formOf, formVerdict, MIN_JUDGED_PUTTS } from './form';
import { DEFAULT_BASELINE, type Putt, type Round } from './types';

const judged = (d: number, made: boolean, extra: Partial<Putt> = {}) =>
  ({ d, made, executionAssessed: true, strike: 'centre', ...extra }) as Putt;

const round = (putts: Putt[][]): Round =>
  ({
    id: 'r',
    date: '2026-11-21',
    finished: true,
    holes: putts.map((ps, i) => ({ hole: i + 1, par: 4, strokes: 2 + ps.length, putts: ps })),
  }) as unknown as Round;

describe('Form, per putt', () => {
  it('is the share of judged strokes that were clean, out of ten', () => {
    const r = round([
      [judged(7, true)],
      [judged(5, true)],
      [judged(11, false, { uncommitted: true }), { d: 1, made: true } as Putt],
      [judged(5, false, { push: true }), { d: 1, made: true } as Putt],
      [judged(18, false), { d: 2, made: true } as Putt],
      [judged(9, false, { decel: true }), { d: 1, made: true } as Putt],
    ]);
    const f = formOf(r, DEFAULT_BASELINE)!;
    expect(f.judged).toBe(6);
    expect(f.clean).toBe(3);
    expect(f.score).toBe(5);
    expect(f.holes.map((h) => h.clean)).toEqual([true, true, false, false, true, false]);
  });

  it('never counts a lip-out or a misread against the stroke', () => {
    const lipped = judged(5, false, { lip: true });
    const misread = judged(8, false, { readAs: 2, brokeAs: 1, breakDirs: ['L→R'] } as Partial<Putt>);
    const r = round([[lipped], [misread], [judged(6, true)], [judged(7, true)], [judged(4, true)], [judged(9, true)]]);
    const f = formOf(r, DEFAULT_BASELINE)!;
    expect(f.clean).toBe(6);
    expect(f.read).toEqual({ right: 0, of: 1, wrongHoles: [2] });
    expect(f.lips).toEqual([{ hole: 1, d: 5, clean: true }]);
  });

  it('scores a straight putt read straight as a right read, the way the picker says it', () => {
    const r = round([
      [judged(4, true, { readAs: 0, breakDirs: ['straight'] } as Partial<Putt>)],
      [judged(15, false, { readAs: 1, breakDirs: ['straight'] } as Partial<Putt>)],
      ...Array.from({ length: 4 }, () => [judged(6, true)]),
    ]);
    expect(formOf(r, DEFAULT_BASELINE)!.read).toEqual({ right: 1, of: 2, wrongHoles: [2] });
  });

  it('does not count a putt where only the strike was tagged', () => {
    const strikeOnly = (d: number) => ({ d, made: false, strike: 'centre' }) as Putt;
    const r = round(Array.from({ length: 8 }, () => [strikeOnly(9)]));
    expect(formOf(r, DEFAULT_BASELINE)).toBeNull();
  });

  it('has nothing to say below the minimum, rather than a number off one bad stroke', () => {
    const r = round(Array.from({ length: MIN_JUDGED_PUTTS - 1 }, () => [judged(10, false, { pull: true })]));
    expect(formOf(r, DEFAULT_BASELINE)).toBeNull();
  });

  it('names the band and says the round in a line', () => {
    expect(formBand(4.4).word).toBe('Fair');
    expect(formBand(7.8).word).toBe('Solid');
    const f = { score: 4.4, read: { right: 7, of: 9, wrongHoles: [3, 6] } } as Parameters<typeof formVerdict>[0];
    expect(formVerdict(f)).toBe('Hit it OK, read it well.');
  });
});
