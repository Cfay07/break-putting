import { describe, expect, it } from 'vitest';
import { finishWords, puttLines } from '../components/RoundTabs';
import { roundStats } from './stats';
import { DEFAULT_BASELINE, type Putt, type Round } from './types';

const round = {
  id: 'r',
  label: 'r',
  date: '2026-11-21',
  putterId: 'p',
  holeCount: 2,
  finished: true,
  holes: [
    { hole: 1, par: 4, strokes: 5, putts: [{ d: 30, made: false, speed: 'short', missSide: 'online' }, { d: 4, made: false }, { d: 1, made: true }] },
    { hole: 2, par: 3, strokes: 2, putts: [{ d: 12, made: true }] },
  ],
} as unknown as Round;

describe('round tab putt lines', () => {
  it('adds up to the round strokes gained, putt by putt', () => {
    const total = puttLines(round, DEFAULT_BASELINE).reduce((a, l) => a + l.sg, 0);
    expect(total).toBeCloseTo(roundStats(round, DEFAULT_BASELINE).sg, 6);
  });

  it('records what each putt left', () => {
    expect(puttLines(round, DEFAULT_BASELINE).map((l) => l.leave)).toEqual([4, 1, 0, 0]);
  });

  it('says a miss the way the logging screen did', () => {
    expect(finishWords({ d: 30, made: false, speed: 'short', missSide: 'online' } as Putt)).toBe('short, on line');
    expect(finishWords({ d: 5, made: false, lip: true } as Putt)).toBe('lipped out');
  });
});
