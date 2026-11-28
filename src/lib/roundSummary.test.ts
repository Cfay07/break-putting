import { describe, expect, it } from 'vitest';
import { roundSummary, shortCourse } from './roundSummary';
import { DEFAULT_BASELINE } from './types';
import type { Putt, Round } from './types';

const p = (d: number, made: boolean) => ({ d, made }) as Putt;

describe('round summary', () => {
  it('names the missed short putts and what they cost, and leaves the shot of the round to Highlights', () => {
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
    expect(roundSummary(round)).toBe(
      'Missed 5-footers on 4 and 6 put 2 strokes on the card.',
    );
  });

  it('calls a lipped short putt a lip-out, not a miss', () => {
    const round = {
      id: 'r',
      date: '2026-11-28',
      holes: [
        { hole: 13, par: 4, putts: [p(16, false), p(1, true)] },
        { hole: 14, par: 5, putts: [p(18, false), p(2, true)] },
        { hole: 15, par: 3, putts: [{ d: 4, made: false, lip: true } as Putt, p(1, true)] },
      ],
    } as unknown as Round;
    expect(roundSummary(round)).toBe('4-foot lip-out on 15 put 1 stroke on the card.');
  });

  it('says how much of the loss came on putts that lipped out on line at good speed, without taking it off', () => {
    const lip = (d: number) => ({ d, made: false, lip: true, missSide: 'online', speed: 'good' }) as Putt;
    const round = {
      id: 'r',
      date: '2026-11-28',
      bumpy: 3,
      holes: [
        { hole: 1, par: 4, putts: [p(20, false), p(2, true)] },
        { hole: 2, par: 4, putts: [lip(7), p(1, true)] },
        { hole: 3, par: 3, putts: [lip(4), p(1, true)] },
      ],
    } as unknown as Round;
    expect(roundSummary(round, DEFAULT_BASELINE)).toMatch(
      /On bumpy greens, 2 putts lipped out on line at good speed\. Those 2 holes cost \d\.\d\d of the \d\.\d\d lost\.$/,
    );
    expect(roundSummary({ ...round, bumpy: 1 } as Round, DEFAULT_BASELINE)).toMatch(/ 2 putts lipped out on line/);
  });

  it('shortens course names to what you would say', () => {
    expect(shortCourse('The Club At Strawberry Creek')).toBe('Strawberry Creek');
    expect(shortCourse('Ives Grove Golf Links (Red/White)')).toBe('Ives Grove');
    expect(shortCourse('Brighton Dale Links · Blue Spruce 18')).toBe('Brighton Dale');
    expect(shortCourse('The Glen Club')).toBe('The Glen Club');
    expect(shortCourse('Sun Prairie Golf Club')).toBe('Sun Prairie');
  });
});
