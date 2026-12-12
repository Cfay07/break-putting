import { describe, expect, it } from 'vitest';
import { BOARDS, board, bounceBack, fmtMinutes, seasonStart, timePracticed, weeklyCrown, weeklyMatchups, windowRange } from './board';
import type { TeamRound } from './teams';

const now = Date.parse('2026-11-16T18:00:00Z');
const def = (k: string) => BOARDS.find((b) => b.key === k)!;

function round(user: string, played_on: string, sg: number, over: Partial<TeamRound> = {}): TeamRound {
  return {
    user_id: user,
    round_id: `${user}-${played_on}`,
    played_on,
    course: 'Here',
    holes_played: 18,
    score: 75,
    putts: 30,
    three_putts: 1,
    sg,
    competitive: false,
    detail: [],
    ...over,
  };
}

describe('windows', () => {
  it('starts the season on August 1, so January belongs to the fall before', () => {
    expect(seasonStart(Date.parse('2027-01-10T12:00:00Z'))).toBe('2026-08-01');
    expect(seasonStart(now)).toBe('2026-08-01');
  });
  it('compares a week with the week before it', () => {
    expect(windowRange('week', now)).toEqual({ from: '2026-11-09', prevFrom: '2026-11-02' });
  });
});

const holes = (pairs: [number, number, number?][]) => pairs.map(([d, p, v], i) => ({ h: i + 1, p, d, v: v ?? 0 }));
/** n six-footers, made of them holed. */
const sixes = (made: number, n: number) =>
  holes(Array.from({ length: n }, (_, i) => [6, i < made ? 1 : 2] as [number, number]));

describe('board', () => {
  it('ranks six-footers by the window and leaves out rounds outside it', () => {
    const rows = board(
      def('six'),
      ['a', 'b'],
      [
        round('a', '2026-11-12', 0, { detail: sixes(4, 8) }),
        round('b', '2026-11-12', 0, { detail: sixes(6, 8) }),
        round('a', '2026-10-01', 0, { detail: sixes(8, 8) }),
      ],
      [],
      'week',
      false,
      now,
    );
    expect(rows.map((r) => [r.user, r.place, r.value?.n])).toEqual([
      ['b', 1, '6 of 8'],
      ['a', 2, '4 of 8'],
    ]);
  });

  it('shares a place on a tie', () => {
    const rows = board(
      def('six'),
      ['a', 'b', 'c'],
      [
        round('a', '2026-11-12', 0, { detail: sixes(5, 8) }),
        round('b', '2026-11-12', 0, { detail: sixes(5, 8) }),
        round('c', '2026-11-12', 0, { detail: sixes(2, 8) }),
      ],
      [],
      'week',
      false,
      now,
    );
    expect(rows.map((r) => r.place)).toEqual([1, 1, 3]);
  });

  it('counts places moved since the window before', () => {
    const rounds = [
      round('a', '2026-11-05', 0, { detail: sixes(8, 8) }),
      round('b', '2026-11-05', 0, { detail: sixes(2, 8) }),
      round('a', '2026-11-12', 0, { detail: sixes(2, 8) }),
      round('b', '2026-11-12', 0, { detail: sixes(8, 8) }),
    ];
    const rows = board(def('six'), ['a', 'b'], rounds, [], 'week', false, now);
    expect(rows.find((r) => r.user === 'b')!.moved).toBe(1);
    expect(rows.find((r) => r.user === 'a')!.moved).toBe(-1);
  });

  it('keeps a player with too few putts at the bottom, unranked', () => {
    const rows = board(
      def('six'),
      ['a', 'b'],
      [round('a', '2026-11-12', 0, { detail: sixes(4, 8) }), round('b', '2026-11-12', 0, { detail: sixes(3, 3) })],
      [],
      'week',
      false,
      now,
    );
    expect(rows[1]).toMatchObject({ user: 'b', place: null, value: null });
  });

  it('never ranks on putts per round', () => {
    expect(BOARDS.map((b) => b.key)).not.toContain('putts');
  });

  it('counts bounce-back only on the hole after a mistake', () => {
    // Hole 1 three-putt, hole 2 par: good. Hole 3 missed a 4-footer, hole 4 bogey: not.
    const detail = holes([
      [30, 3, 1],
      [12, 2, 0],
      [4, 2, 1],
      [20, 2, 1],
    ]);
    expect(bounceBack([round('a', '2026-11-12', 0, { detail })])).toEqual({ n: 2, good: 1 });
  });

  it('ranks the best weekly test', () => {
    const practice = [
      { user_id: 'a', set_id: '1', played_on: '2026-11-12', title: 'Gate', kind: 'set' as const, made: 5, attempts: 20 },
      { user_id: 'b', set_id: '2', played_on: '2026-11-12', title: 'Test', kind: 'test' as const, made: 13, attempts: 18 },
    ];
    expect(board(def('test'), ['a', 'b'], [], practice, 'week', false, now)[0]).toMatchObject({ user: 'b', value: { v: 13 } });
  });
});

describe('time practiced', () => {
  const set = (start: string, end: string, attempts = 20) => ({
    user_id: 'a',
    set_id: start,
    played_on: '2026-11-12',
    title: 'Gate',
    kind: 'set' as const,
    made: 10,
    attempts,
    started_at: `2026-11-12T${start}:00Z`,
    ended_at: `2026-11-12T${end}:00Z`,
  });

  it('joins sets inside ten minutes into one sitting and cuts longer gaps', () => {
    // 10:00-10:15, 10:20-10:30 is one sitting of 30 minutes. 12:00-12:10 is a second sitting.
    expect(timePracticed([set('10:00', '10:15'), set('10:20', '10:30'), set('12:00', '12:10')])).toEqual({
      minutes: 40,
      sittings: 2,
    });
  });

  it('caps a set left open with nothing logged', () => {
    expect(timePracticed([set('10:00', '13:00', 5)]).minutes).toBe(10);
  });

  it('counts no minutes for sets saved before times were kept', () => {
    expect(timePracticed([{ ...set('10:00', '10:15'), started_at: null, ended_at: null }]).minutes).toBe(0);
  });

  it('prints hours and minutes', () => {
    expect(fmtMinutes(48)).toBe('48m');
    expect(fmtMinutes(312)).toBe('5h 12m');
  });
});

describe('weeklyCrown, matchups & most improved', () => {
  it('ranks Most improved by SG jump between earlier and newer rounds', () => {
    const rs = [
      round('a', '2026-11-01', -3),
      round('a', '2026-11-05', -1),
      round('a', '2026-11-10', 1),
      round('b', '2026-11-01', 1),
      round('b', '2026-11-05', 0.5),
      round('b', '2026-11-10', 0),
    ];
    const rows = board(def('improved'), ['a', 'b'], rs, [], 'month', false, now);
    expect(rows[0].user).toBe('a');
    expect(rows[0].value!.v).toBeGreaterThan(2);
  });

  it('pairs roster players deterministically for the Monday–Sunday weekly matchup', () => {
    const wed = Date.parse('2026-11-18T15:00:00Z');
    const sat = Date.parse('2026-11-21T15:00:00Z');
    const m1 = weeklyMatchups(['a', 'b', 'c', 'd'], [], [], wed);
    const m2 = weeklyMatchups(['a', 'b', 'c', 'd'], [], [], sat);
    expect(m1.pairs).toHaveLength(2);
    expect(m1.pairs.map((p) => [p.a, p.b])).toEqual(m2.pairs.map((p) => [p.a, p.b]));
    const crown = weeklyCrown(['a', 'b'], [], [], wed);
    expect(crown.monday).toBe('2026-11-16');
  });
});
