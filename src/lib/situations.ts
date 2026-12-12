import { holeSG } from './sg';
import { holedOut, holeVsPar, type Hole, type Round } from './types';

/**
 * Putting in the situations your rounds already record but nothing read: what you do with the
 * greens you hit and the ones you miss, with and without a card in your pocket, on true and bumpy
 * greens, and at each stage of a round.
 */

const counted = (rounds: Round[]) => rounds.filter((r) => r.finished && !r.practice);
const scored = (h: Hole) => h.par !== undefined && (h.strokes ?? 0) > 0;
/** On in regulation: two putts left for par. A chip-in from off the green is not a green hit. */
const greenHit = (h: Hole) => scored(h) && h.putts.length > 0 && h.strokes! - h.putts.length <= h.par! - 2;

export interface Conversion {
  greens: number;
  birdies: number;
  missed: number;
  saves: number;
}

/** Birdies or better from greens hit, and pars or better from greens missed. */
export function conversion(rounds: Round[]): Conversion {
  const holes = rounds.flatMap((r) => r.holes.filter(scored));
  const hit = holes.filter(greenHit);
  const missed = holes.filter((h) => !greenHit(h));
  return {
    greens: hit.length,
    birdies: hit.filter((h) => h.strokes! < h.par!).length,
    missed: missed.length,
    saves: missed.filter((h) => h.strokes! <= h.par!).length,
  };
}

export interface GroupLine {
  label: string;
  rounds: number;
  holes: number;
  /** Per 18 holes so nines and eighteens sit together. */
  toPar: number | null;
  sg: number | null;
  putts: number | null;
  threes: number | null;
  short: { made: number; tried: number };
  conv: Conversion;
}

function line(label: string, rounds: Round[], holes: Hole[], baseline: [number, number][]): GroupLine {
  const putted = holes.filter((h) => h.putts.length > 0);
  const vsHoles = holes.filter((h) => (h.putts.length > 0 || holedOut(h)) && holeVsPar(h) !== undefined);
  const per18 = (n: number) => (putted.length ? (n / putted.length) * 18 : null);
  const sg = putted.reduce(
    (a, h) =>
      a +
      holeSG(
        baseline,
        h.putts.map((p) => p.d),
        h.putts.length,
      ),
    0,
  );
  const short = holes.flatMap((h) => h.putts.filter((p) => p.d >= 3 && p.d <= 10));
  return {
    label,
    rounds: rounds.length,
    holes: putted.length,
    toPar: vsHoles.length ? (vsHoles.reduce((a, h) => a + holeVsPar(h)!, 0) / vsHoles.length) * 18 : null,
    sg: per18(sg),
    putts: per18(putted.reduce((a, h) => a + h.putts.length, 0)),
    threes: per18(putted.filter((h) => h.putts.length >= 3).length),
    short: { made: short.filter((p) => p.made).length, tried: short.length },
    conv: conversion([{ holes } as Round]),
  };
}

/** Rounds split into named groups, each read the same way. Empty groups are left out. */
export function compare(groups: { label: string; rounds: Round[] }[], baseline: [number, number][]): GroupLine[] {
  return groups
    .map((g) => ({ ...g, rounds: counted(g.rounds) }))
    .filter((g) => g.rounds.length > 0)
    .map((g) =>
      line(
        g.label,
        g.rounds,
        g.rounds.flatMap((r) => r.holes),
        baseline,
      ),
    );
}

export const tournamentVsCasual = (rounds: Round[], baseline: [number, number][]) =>
  compare(
    [
      { label: 'Tournament', rounds: rounds.filter((r) => r.competitive) },
      { label: 'Casual', rounds: rounds.filter((r) => !r.competitive) },
    ],
    baseline,
  );

/** How true the greens rolled, as you marked it: 1 smooth, 2 average, 3 bumpy. Unmarked rounds stay out. */
export const byTrueness = (rounds: Round[], baseline: [number, number][]) =>
  compare(
    [
      { label: 'Smooth', rounds: rounds.filter((r) => r.bumpy === 1) },
      { label: 'Average', rounds: rounds.filter((r) => r.bumpy === 2) },
      { label: 'Bumpy', rounds: rounds.filter((r) => r.bumpy === 3) },
    ],
    baseline,
  );

/**
 * Each stage of a round, in the order the holes were played: the first three, the last three, the
 * hole you lose the most on, then the two nines of an eighteen. A shotgun start still reads right, since it goes
 * by order played rather than hole number.
 */
export function byStretch(rounds: Round[], baseline: [number, number][]): GroupLine[] {
  const rs = counted(rounds);
  const played = (r: Round) => r.holes.filter((h) => h.putts.length > 0 || scored(h));
  const pick = (f: (holes: Hole[]) => Hole[]) => rs.flatMap((r) => f(played(r)));
  const out = [
    line(
      'First 3 holes',
      rs,
      pick((hs) => hs.slice(0, 3)),
      baseline,
    ),
    line(
      'Last 3 holes',
      rs,
      pick((hs) => hs.slice(-3)),
      baseline,
    ),
    ...worstPosition(rs, played, baseline),
  ];
  // Nines by hole number, from every round that played them, so a front-nine-only round counts
  // toward the front nine instead of leaving both nines on the eighteen-hole rounds alone.
  const nine = (label: string, inNine: (h: Hole) => boolean) => {
    const withIt = rs.filter((r) => played(r).some(inNine));
    return line(
      label,
      withIt,
      withIt.flatMap((r) => played(r).filter(inNine)),
      baseline,
    );
  };
  out.push(
    nine('Front nine', (h) => h.hole <= 9),
    nine('Back nine', (h) => h.hole >= 10),
  );
  return out.filter((l) => l.holes > 0);
}

/** Holes at one spot in the order before that spot can be called your worst. */
const MIN_AT_SPOT = 10;

const ordinalOf = (n: number) => {
  const t = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${t}`;
};

/** The spot in the round (the 1st hole played, the 2nd...) where you give back the most, on average. */
function worstPosition(rs: Round[], played: (r: Round) => Hole[], baseline: [number, number][]): GroupLine[] {
  const spots = new Map<number, Hole[]>();
  for (const r of rs)
    played(r).forEach((h, i) => {
      if (h.putts.length) spots.set(i, [...(spots.get(i) ?? []), h]);
    });
  const lines = [...spots.entries()]
    .filter(([, holes]) => holes.length >= MIN_AT_SPOT)
    .map(([i, holes]) => ({
      ...line(`Worst hole: the ${ordinalOf(i + 1)}`, rs, holes, baseline),
      rounds: holes.length,
    }))
    .filter((l) => l.sg !== null);
  if (!lines.length) return [];
  return [lines.reduce((a, l) => (l.sg! < a.sg! ? l : a))];
}

const WEEKDAYS: readonly [number, string][] = [
  [1, 'Monday'],
  [2, 'Tuesday'],
  [3, 'Wednesday'],
  [4, 'Thursday'],
  [5, 'Friday'],
  [6, 'Saturday'],
  [0, 'Sunday'],
];

/** 0 = Sunday .. 6 = Saturday on the local calendar, never shifted a day by UTC midnight parsing. */
export function dayOfWeek(date: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return null;
  const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(dt.getTime()) ? null : dt.getDay();
}

/** Weekdays against weekends, then each day of the week you have played, Monday through Sunday. */
export function byDayOfWeek(
  rounds: Round[],
  baseline: [number, number][],
): { split: GroupLine[]; days: GroupLine[] } {
  const rs = counted(rounds);
  const split = compare(
    [
      {
        label: 'Weekdays',
        rounds: rs.filter((r) => {
          const d = dayOfWeek(r.date);
          return d !== null && d >= 1 && d <= 5;
        }),
      },
      {
        label: 'Weekends',
        rounds: rs.filter((r) => {
          const d = dayOfWeek(r.date);
          return d === 0 || d === 6;
        }),
      },
    ],
    baseline,
  );
  const days = compare(
    WEEKDAYS.map(([dow, label]) => ({
      label,
      rounds: rs.filter((r) => dayOfWeek(r.date) === dow),
    })),
    baseline,
  );
  return { split, days };
}

/**
 * Local tee-off hour (9.5 = 9:30 am) only when the round was started live on that calendar date
 * during golf hours (5 am to 9 pm). Imported or backdated rounds carry no real tee time and stay out.
 */
export function roundStartHour(r: Round): number | null {
  if (!r.startedAt) return null;
  const dt = new Date(r.startedAt);
  if (Number.isNaN(dt.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, '0');
  const ymd = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
  if (ymd !== r.date) return null;
  const h = dt.getHours() + dt.getMinutes() / 60;
  return h >= 5 && h < 21 ? h : null;
}

/** Morning (before 11 am), Midday (11 am to 3 pm) and Late (3 pm on) from live-started rounds. */
export function byTimeOfDay(
  rounds: Round[],
  baseline: [number, number][],
): { lines: GroupLine[]; timedRounds: number; totalRounds: number } {
  const rs = counted(rounds);
  const timed = rs
    .map((r) => ({ r, h: roundStartHour(r) }))
    .filter((x): x is { r: Round; h: number } => x.h !== null);
  const lines = compare(
    [
      { label: 'Morning', rounds: timed.filter((x) => x.h < 11).map((x) => x.r) },
      { label: 'Midday', rounds: timed.filter((x) => x.h >= 11 && x.h < 15).map((x) => x.r) },
      { label: 'Late', rounds: timed.filter((x) => x.h >= 15).map((x) => x.r) },
    ],
    baseline,
  );
  return { lines, timedRounds: timed.length, totalRounds: rs.length };
}
