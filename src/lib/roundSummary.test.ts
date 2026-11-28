import { describe, expect, it } from 'vitest';
import { roundSummary, shortCourse } from './roundSummary';
import { DEFAULT_BASELINE, type Putt, type Round } from './types';

const p = (d: number, made: boolean) => ({ d, made }) as Putt;

describe('round summary', () => {
  it('names the missed short putts, what they cost, and the putt of the round', () => {
    const round = {
      id: 'r',
      date: '2026-11-21',
      holes: [
        { hole: 1, par: 4, putts: [p(7, true)] },
        { hole: 2, par: 4, putts: [p(20, false), p(1, true)] },
        { hole: 3, par: 4, putts: [p(30, false), p(1, true)] },
        { hole: 4, par: 3, putts: [p(5, false), p(1, true)] },
        { hole: 6, par: 4, putts: [p(5, false), p(1, true)] },
        { hole: 8, par: 3, putts: [p(14, true)] },
      ],
    } as unknown as Round;
    expect(roundSummary(round, DEFAULT_BASELINE)).toBe(
      'Missed 5-footers on 4 and 6 put 2 strokes on the card. The 14-footer on 8 was the putt of the round.',
    );
  });

  it('shortens course names to what you would say', () => {
    expect(shortCourse('The Club At Strawberry Creek')).toBe('Strawberry Creek');
    expect(shortCourse('Ives Grove Golf Links (Red/White)')).toBe('Ives Grove');
    expect(shortCourse('Brighton Dale Links · Blue Spruce 18')).toBe('Brighton Dale');
    expect(shortCourse('The Glen Club')).toBe('The Glen Club');
    expect(shortCourse('Sun Prairie Golf Club')).toBe('Sun Prairie');
  });
});
