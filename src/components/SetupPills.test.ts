import { describe, expect, it } from 'vitest';
import { courseWord, greensDay } from './SetupPills';

describe('courseWord', () => {
  it('reads slope against the standard course of 113', () => {
    expect(courseWord(110)).toBe('Easy');
    expect(courseWord(120)).toBe('Average');
    expect(courseWord(128)).toBe('Tough');
    expect(courseWord(140)).toBe('Very tough');
  });
});

describe('greensDay', () => {
  it('averages whatever is known and says nothing when nothing is', () => {
    expect(greensDay({}, null)).toBeNull();
    expect(greensDay({ greenSpeed: 'slow' }, null)).toBe('Easy');
    expect(greensDay({ greenSpeed: 'fast', bumpy: 3 }, null)).toBe('Very tough');
    expect(greensDay({ greenSpeed: 'medium' }, 2.0)).toBe('Average');
    expect(greensDay({ aerated: true }, 1.2)).toBe('Tough');
    expect(greensDay({ bumpy: 1 }, 1.2)).toBe('Easy');
  });
});
