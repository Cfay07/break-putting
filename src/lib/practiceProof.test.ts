import { describe, expect, it } from 'vitest';
import { practiceToCourseProof, weeklyActivityStreak } from './practiceProof';
import { DEFAULT_BASELINE, type PracticeSet, type Round } from './types';

function makeRound(id: string, date: string, make6ft: boolean): Round {
  return {
    id,
    label: id,
    date,
    putterId: 'p1',
    holeCount: 9,
    finished: true,
    holes: Array.from({ length: 9 }, (_, i) => ({
      hole: i + 1,
      par: 4,
      putts: make6ft ? [{ d: 6, made: true }] : [{ d: 6, made: false }, { d: 1, made: true }],
    })),
  } as Round;
}

describe('weeklyActivityStreak & practiceToCourseProof', () => {
  it('keeps weekly streak alive across rounds and practice-only weeks', () => {
    const rounds = [makeRound('r1', '2026-11-24', true)]; // week of Nov 23
    const practice: PracticeSet[] = [
      { id: 's1', date: '2026-12-02', drill: 'd', surface: 'indoor', made: 15, attempts: 20 }, // week of Nov 30
      { id: 's2', date: '2026-12-09', drill: 'weekly-test', surface: 'indoor', made: 12, attempts: 18 }, // week of Dec 7
    ];
    const st = weeklyActivityStreak(rounds, practice, '2026-12-12');
    expect(st.current).toBe(3);
    expect(st.best).toBe(3);
    expect(st.activeThisWeek).toBe(true);
  });

  it('computes a Before/After Practice -> Course Proof Card when practice sits between rounds', () => {
    const rounds = [
      makeRound('r1', '2026-10-01', false),
      makeRound('r2', '2026-10-05', false),
      makeRound('r3', '2026-10-20', true),
      makeRound('r4', '2026-10-25', true),
    ];
    const sets: PracticeSet[] = [
      {
        id: 'p1',
        date: '2026-10-10',
        drill: 'six',
        surface: 'green',
        made: 8,
        attempts: 10,
        stations: [{ d: 6, mode: 'make', made: 8, attempts: 10 }],
      },
      {
        id: 'p2',
        date: '2026-10-12',
        drill: 'six',
        surface: 'green',
        made: 9,
        attempts: 10,
        stations: [{ d: 6, mode: 'make', made: 9, attempts: 10 }],
      },
      {
        id: 'p3',
        date: '2026-10-15',
        drill: 'six',
        surface: 'green',
        made: 9,
        attempts: 10,
        stations: [{ d: 6, mode: 'make', made: 9, attempts: 10 }],
      },
    ];
    const proof = practiceToCourseProof(sets, rounds, DEFAULT_BASELINE);
    expect(proof).not.toBeNull();
    expect(proof!.bandLabel).toBe('6 to 10 ft');
    expect(proof!.beforePct).toBe(0);
    expect(proof!.afterPct).toBe(100);
    expect(proof!.sgDeltaPer18).toBeGreaterThan(0);
  });
});
