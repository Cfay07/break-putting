import { conversion } from './situations';
import { roundStats } from './stats';
import { byPlayed, holeVsPar, type Round } from './types';

/**
 * Rounds in a row that cleared a bar. A round with nothing to judge the bar on (no scores, no
 * short putts) is skipped, so it neither keeps a run going nor ends one.
 */

interface StreakDef {
  key: string;
  label: string;
  /** How it reads next to a count on a round: "7x no three-putt". */
  short: string;
  test: (r: Round, baseline: [number, number][]) => boolean | null;
  /**
   * For a run broken on one hole, whether a hole kept it. Holes are then counted from the hole that
   * broke it, the way History counts "holes without a three-putt", not from the next whole round.
   */
  hole?: (h: Round['holes'][number]) => boolean;
}

const putted = (r: Round) => r.holes.filter((h) => h.putts.length > 0);
const scored = (r: Round) => r.holes.filter((h) => holeVsPar(h) !== undefined);

const DEFS: StreakDef[] = [
  {
    key: 'nothree',
    label: 'No three-putts',
    short: 'no three-putt',
    test: (r) => !putted(r).some((h) => h.putts.length >= 3),
    hole: (h) => h.putts.length < 3,
  },
  {
    key: 'gained',
    label: 'Gained strokes putting',
    short: 'gained putting',
    test: (r, b) => roundStats(r, b).sg > 0,
  },
  {
    key: 'putts30',
    label: '30 putts or fewer',
    short: '30 putts or fewer',
    // Scaled so a nine counts at 15.
    test: (r) => {
      const hs = putted(r);
      return hs.reduce((a, h) => a + h.putts.length, 0) <= (30 * hs.length) / 18;
    },
  },
  {
    key: 'inside3',
    label: 'Nothing missed from 3 ft and in',
    short: 'nothing missed inside 3 ft',
    test: (r) => {
      const short = r.holes.flatMap((h) => h.putts.filter((p) => p.d <= 3));
      return short.length ? short.every((p) => p.made) : null;
    },
    hole: (h) => h.putts.every((p) => p.d > 3 || p.made),
  },
  {
    key: 'greens',
    label: 'Half the greens or more',
    short: 'half the greens',
    test: (r, b) => {
      const s = roundStats(r, b);
      return s.scoredHoles >= 9 ? s.gir * 2 >= s.scoredHoles : null;
    },
  },
  {
    key: 'saves',
    label: 'Saved par on half the greens missed',
    short: 'half the misses saved',
    test: (r) => {
      const c = conversion([r]);
      return c.missed >= 3 ? c.saves * 2 >= c.missed : null;
    },
  },
  {
    key: 'nodouble',
    label: 'No double bogeys',
    short: 'no doubles',
    test: (r) => {
      const hs = scored(r);
      return hs.length >= 9 ? hs.every((h) => holeVsPar(h)! < 2) : null;
    },
  },
  {
    key: 'par',
    label: 'Par or better',
    short: 'par or better',
    test: (r) => {
      const hs = scored(r);
      return hs.length >= 9 && hs.length === putted(r).length ? hs.reduce((a, h) => a + holeVsPar(h)!, 0) <= 0 : null;
    },
  },
];

export interface Streak {
  key: string;
  label: string;
  short: string;
  current: number;
  /** The round the current run started on, and the latest one in it. */
  since: Round | null;
  latest: Round | null;
  best: number;
  bestFrom: Round | null;
  bestTo: Round | null;
  /** The round that ended the last run, when nothing is running now. */
  endedOn: Round | null;
  /** Each round's place in its run, for rounds that cleared the bar. */
  counts: Map<string, number>;
  /**
   * Holes in the run as of the end of each round. Runs mix nines and eighteens, so "9 rounds" alone
   * does not say how long it really is. Where one hole can break the run, this counts from that
   * hole, so it includes the rest of the round it broke in and matches History.
   */
  holes: Map<string, number>;
  /** The date the hole count starts from, as of each round: "since Oct 19". */
  holesFrom: Map<string, string>;
}

const MIN_HOLES = 9;

const inOrder = (all: Round[]) =>
  all
    .filter((r) => r.finished && !r.practice && putted(r).length >= MIN_HOLES)
    .sort(byPlayed);

export function streaks(all: Round[], baseline: [number, number][]): Streak[] {
  const rs = inOrder(all);
  return DEFS.map((d) => {
    const counts = new Map<string, number>();
    const roundHoles = new Map<string, number>();
    let runHoles = 0;
    let run: Round[] = [];
    let best: Round[] = [];
    let endedOn: Round | null = null;
    for (const r of rs) {
      const ok = d.test(r, baseline);
      if (ok === null) continue;
      if (ok) {
        run = [...run, r];
        runHoles += putted(r).length;
        counts.set(r.id, run.length);
        roundHoles.set(r.id, runHoles);
        if (run.length > best.length) best = run;
      } else {
        if (run.length) endedOn = r;
        run = [];
        runHoles = 0;
      }
    }
    return {
      key: d.key,
      label: d.label,
      short: d.short,
      current: run.length,
      since: run[0] ?? null,
      latest: run[run.length - 1] ?? null,
      best: best.length,
      bestFrom: best[0] ?? null,
      bestTo: best[best.length - 1] ?? null,
      endedOn: run.length ? null : endedOn,
      counts,
      ...(d.hole ? holesSince(all, d.hole) : { holes: roundHoles, holesFrom: fromRuns(rs, counts) }),
    };
  });
}

/**
 * Holes since the last one that failed, as of the end of each round, across every logged round,
 * and the date of the first hole counted. A three-putt on the 2nd at Shiloh starts the count on
 * the 3rd there, so the date is that round's, even though the run of whole rounds starts later.
 */
function holesSince(all: Round[], ok: (h: Round['holes'][number]) => boolean) {
  const holes = new Map<string, number>();
  const holesFrom = new Map<string, string>();
  let n = 0;
  let from = '';
  const logged = all.filter((r) => r.finished && !r.practice && putted(r).length).sort(byPlayed);
  for (const r of logged) {
    for (const h of putted(r)) {
      if (!ok(h)) n = 0;
      else if (n++ === 0) from = r.date;
    }
    holes.set(r.id, n);
    holesFrom.set(r.id, from);
  }
  return { holes, holesFrom };
}

/** For a run of whole rounds, the count starts on the run's first round. */
function fromRuns(rs: Round[], counts: Map<string, number>): Map<string, string> {
  const out = new Map<string, string>();
  let from = '';
  for (const r of rs) {
    const n = counts.get(r.id);
    if (n === 1) from = r.date;
    if (n) out.set(r.id, from);
  }
  return out;
}

/** A run is worth naming on a round from its third round on. */
export const ROUND_STREAK_MIN = 3;

/** The runs this round was part of, longest first: "7x no three-putt". */
export function roundStreaks(round: Round, all: Round[], baseline: [number, number][]) {
  return streaks(all, baseline)
    .map((s) => ({
      key: s.key,
      short: s.short,
      n: s.counts.get(round.id) ?? 0,
      holes: s.holes.get(round.id) ?? 0,
      from: s.holesFrom.get(round.id) ?? '',
      best: s.best,
    }))
    .filter((s) => s.n >= ROUND_STREAK_MIN)
    .sort((a, b) => b.n - a.n);
}
