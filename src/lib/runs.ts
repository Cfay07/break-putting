import { holeVsPar, type Round } from './types';
import { roundStats } from './stats';

/**
 * Runs that carry from one round into the next: holes without a three-putt, short putts holed.
 * Rounds are taken in date order and holes in hole order, so the 18th of Tuesday is followed by
 * the 1st of Wednesday.
 */
export interface Run {
  current: number;
  /** Where the current run started. */
  since: Round | null;
  best: number;
  bestFrom: Round | null;
  bestTo: Round | null;
}

const logged = (all: Round[]) =>
  all
    .filter((r) => r.finished && !r.practice && r.holes.some((h) => h.putts.length))
    .sort((a, b) => a.date.localeCompare(b.date));

function runOf<T>(all: Round[], items: (r: Round) => T[], ok: (t: T) => boolean): Run {
  let n = 0;
  let since: Round | null = null;
  let best = { n: 0, from: null as Round | null, to: null as Round | null };
  for (const r of logged(all)) {
    for (const t of items(r)) {
      if (ok(t)) {
        if (!n) since = r;
        n++;
        if (n > best.n) best = { n, from: since, to: r };
      } else {
        n = 0;
        since = null;
      }
    }
  }
  return { current: n, since, best: best.n, bestFrom: best.from, bestTo: best.to };
}

export const holesWithoutThree = (all: Round[]) =>
  runOf(
    all,
    (r) => r.holes.filter((h) => h.putts.length),
    (h) => h.putts.length < 3,
  );

/** Every putt from 3 to 5 feet, the range Best inside 5 ft uses, so tap-ins do not pad it. */
export const shortHoled = (all: Round[]) =>
  runOf(
    all,
    (r) => r.holes.flatMap((h) => h.putts.filter((p) => p.d >= 3 && p.d <= 5)),
    (p) => p.made,
  );

export interface Month {
  key: string;
  rounds: number;
  /** Strokes per 18, from scored rounds only. */
  score: number | null;
  /** Strokes gained per 18 against the baseline. */
  gained: number | null;
  /** A putter that first went in the bag this month, after the first month. */
  switched: { putterId: string; date: string } | null;
}

/** Each month you logged, newest first, scaled to 18 holes so a nine counts for what it was. */
export function byMonth(all: Round[], baseline: [number, number][]): Month[] {
  const rs = logged(all);
  const firstUse = new Map<string, string>();
  for (const r of rs) if (!firstUse.has(r.putterId)) firstUse.set(r.putterId, r.date);
  const months = new Map<string, Round[]>();
  for (const r of rs) months.set(r.date.slice(0, 7), [...(months.get(r.date.slice(0, 7)) ?? []), r]);
  const firstMonth = rs[0]?.date.slice(0, 7);

  return [...months.entries()]
    .map(([key, list]) => {
      let holes = 0;
      let sg = 0;
      let scoreHoles = 0;
      let strokes = 0;
      for (const r of list) {
        const s = roundStats(r, baseline);
        holes += s.holesPlayed;
        sg += s.sg;
        const scored = r.holes.filter((h) => holeVsPar(h) !== undefined && h.putts.length);
        if (r.score !== undefined && scored.length) {
          scoreHoles += s.holesPlayed;
          strokes += r.score;
        }
      }
      const switchedTo = [...firstUse.entries()].find(([, d]) => d.slice(0, 7) === key && key !== firstMonth);
      return {
        key,
        rounds: list.length,
        score: scoreHoles ? (strokes / scoreHoles) * 18 : null,
        gained: holes ? (sg / holes) * 18 : null,
        switched: switchedTo ? { putterId: switchedTo[0], date: switchedTo[1] } : null,
      };
    })
    .sort((a, b) => b.key.localeCompare(a.key));
}
