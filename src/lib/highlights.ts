import { triggerOn } from "./bleed";
import { streaks } from "./streaks";
import { expectedPutts, puttSG } from "./sg";
import { holedOut, holeVsPar, type Hole, type Putt, type Round } from "./types";

/**
 * The moments of a round worth a line, and the one that made it.
 *
 * Shot of the round is picked stakes first, then odds. A shot with something riding on it beyond
 * the hole (a chip-in, a hard eagle putt, a comebacker that kept a five-round no-three-putt run
 * going) outranks a putt that only had the hole riding on it, because that is the one you
 * remember on the drive home. Inside a tier the longest odds win, meaning the lowest make chance
 * from your own make model. Two tiebreaks: of two saves of the same run within five points, the
 * one on the last hole sealed it; and birdie beats par within a couple of points.
 *
 * Every other moment has to clear a bar to make the list at all, so an ordinary round says
 * nothing rather than dressing up a routine two-putt.
 */

export type MomentKind =
  "chipin" | "eagle" | "birdie" | "save" | "comeback" | "bleed" | "lag";

export interface Moment {
  kind: MomentKind;
  hole: number;
  /** Feet. Null for a chip-in. */
  d: number | null;
  /** Make chance before it was hit. Null for a chip-in. */
  chance: number | null;
  gained: number;
  /** A comebacker that kept the no-three-putt run alive: rounds counting this one, holes up to and including this putt. */
  kept?: { rounds: number; holes: number; from: string };
  /** Holed on the last hole of the round. A run saved there is a run sealed. */
  closing?: boolean;
  /** What the putt was for, as a row title: "Birdie putt", "Par save". */
  title: string;
}

/** Bars a moment clears to be named at all. The 35 and 40 are first guesses, checked against real rounds. */
export const BARS = {
  birdie: 0.35,
  save: 0.4,
  comebackFt: 6,
  bleedFt: 10,
  lagFt: 30,
  lagLeave: 3,
  /** A holed putt for par or better under this is a shot-of-the-round candidate. */
  shot: 0.5,
  /** A streak save easier than this is a tap-in with a story, not a shot. */
  keeper: 0.7,
  /** A run this long is worth a clutch putt. Three rounds is a start, not something to protect. */
  keeperRun: 5,
} as const;

const TIE = 0.02;
/** How close two saves of the same run have to be before the last hole breaks the tie. */
export const CLOSING_TIE = 0.05;

export type ChanceOf = (p: Putt) => number | null;

/** Your model when it can speak, the tour table when it cannot. */
export function chanceWith(
  model: ChanceOf | null,
  baseline: [number, number][],
): ChanceOf {
  return (p) =>
    model?.(p) ??
    Math.min(0.99, Math.max(0.01, 2 - expectedPutts(baseline, p.d)));
}

export interface RunIn {
  /** No-three-putt run counting this round, in rounds, or 0 when the round did not keep it. */
  rounds: number;
  /** Holes since the last three-putt. */
  holes: number;
  /** The date the hole count starts from. */
  from?: string;
}

export function roundMoments(
  round: Round,
  baseline: [number, number][],
  chanceOf: ChanceOf,
  run: RunIn,
): Moment[] {
  const out: Moment[] = [];
  const played = round.holes.filter((h) => h.putts.length || holedOut(h));
  played.forEach((h, k) => {
    const vs = holeVsPar(h);
    if (holedOut(h)) {
      if (vs !== undefined && vs <= 0)
        out.push({
          kind: "chipin",
          hole: h.hole,
          d: null,
          chance: null,
          gained: 0,
          title: "Chip-in",
        });
      return;
    }
    const i = h.putts.length - 1;
    const last = h.putts[i];
    if (!last.made) return;
    const chance = chanceOf(last);
    const gained = puttSG(baseline, last.d, true, 0) ?? 0;
    const at = {
      hole: h.hole,
      d: last.d,
      chance,
      gained,
      ...(k === played.length - 1 ? { closing: true } : {}),
    };
    const c = chance ?? 1;

    if (vs !== undefined && vs <= -2)
      out.push({ ...at, kind: "eagle", title: "Eagle putt" });
    else if (vs === -1 && c < BARS.birdie)
      out.push({ ...at, kind: "birdie", title: "Birdie putt" });
    else if (vs === 0 && i === 0 && c < BARS.save)
      out.push({ ...at, kind: "save", title: "Par save" });

    if (i === 1 && last.d >= BARS.comebackFt) {
      const keeps = run.rounds >= BARS.keeperRun && c < BARS.keeper;
      // The run as it stood when this putt dropped, not at the end of the round.
      const after = round.holes.slice(round.holes.indexOf(h) + 1).filter((x) => x.putts.length).length;
      out.push({
        ...at,
        kind: "comeback",
        title: "Comeback putt",
        ...(keeps ? { kept: { rounds: run.rounds, holes: run.holes - after, from: run.from ?? '' } } : {}),
      });
    }
    const prev = played[k - 1] as Hole | undefined;
    const afterBleed = prev && triggerOn(prev) && (holeVsPar(prev) ?? 0) > 0;
    if (
      (afterBleed &&
        vs !== undefined &&
        vs <= 0 &&
        last.d >= BARS.comebackFt) ||
      (vs === 1 && last.d >= BARS.bleedFt)
    ) {
      out.push({
        ...at,
        kind: "bleed",
        title: vs === 1 ? "Bogey putt" : "Stopped the bleeding",
      });
    }
  });

  const lags = round.holes
    .filter(
      (h) =>
        h.putts.length === 2 &&
        h.putts[0].d >= BARS.lagFt &&
        h.putts[1].d <= BARS.lagLeave &&
        h.putts[1].made,
    )
    .sort((a, b) => b.putts[0].d - a.putts[0].d);
  if (lags[0]) {
    const p = lags[0].putts[0];
    out.push({
      kind: "lag",
      hole: lags[0].hole,
      d: p.d,
      chance: null,
      gained: puttSG(baseline, p.d, false, lags[0].putts[1].d) ?? 0,
      title: "Lag of the round",
    });
  }
  return out;
}

/** An eagle from five feet was made by the approach. It jumps the line only when the putt was hard too. */
const tier = (m: Moment) =>
  m.kind === "chipin" ||
  m.kept ||
  (m.kind === "eagle" && (m.chance ?? 1) < BARS.shot)
    ? 1
    : 2;
const forPar = (m: Moment) =>
  m.kind === "birdie" || m.kind === "eagle" || m.kind === "chipin";

/** The X-factor of the round, or null when nothing earned it. */
export function shotOfTheRound(moments: Moment[], round: Round): Moment | null {
  const vsOf = (hole: number) =>
    holeVsPar(round.holes.find((h) => h.hole === hole)!) ?? 0;
  const pool = moments.filter(
    (m) =>
      m.kind !== "lag" &&
      (tier(m) === 1 || (vsOf(m.hole) <= 0 && (m.chance ?? 1) < BARS.shot)),
  );
  pool.sort((a, b) => {
    if (tier(a) !== tier(b)) return tier(a) - tier(b);
    const ca = a.chance ?? 0;
    const cb = b.chance ?? 0;
    // Two saves of the same run within a few points: the one on the last hole sealed it. A clearly
    // harder save earlier still wins, so the crown does not just live on 18.
    if (
      a.kept &&
      b.kept &&
      !!a.closing !== !!b.closing &&
      Math.abs(ca - cb) <= CLOSING_TIE
    )
      return a.closing ? -1 : 1;
    if (Math.abs(ca - cb) > TIE) return ca - cb;
    return Number(forPar(b)) - Number(forPar(a));
  });
  return pool[0] ?? null;
}

/** "An 18% chance", "A 52% chance": the article follows how the number is said. */
export function chanceText(c: number): string {
  const pct = Math.round(c * 100);
  return `${pct === 8 || pct === 11 || pct === 18 || (pct >= 80 && pct < 90) ? "An" : "A"} ${pct}% chance`;
}

/** "Par save, 14 ft on 8. An 18% chance" and its kin, for the shot row. */
export function shotLine(m: Moment): string {
  if (m.kind === "chipin") return `Chipped in on ${m.hole}`;
  const what = `${m.title}, ${m.d} ft on ${m.hole}`;
  if (m.kept)
    return `${what}. ${m.closing ? "Sealed the no three-putt run on the last hole" : "Kept the no three-putt run alive"}`;
  return m.chance !== null ? `${what}. ${chanceText(m.chance)}` : what;
}

/** Every moment of the round and the shot of it, with the no-three-putt run this round kept. */
export function roundHighlights(
  round: Round,
  all: Round[],
  baseline: [number, number][],
  model: ChanceOf | null,
): { moments: Moment[]; shot: Moment | null } {
  const nothree = streaks(all, baseline).find((x) => x.key === "nothree");
  const run = {
    rounds: nothree?.counts.get(round.id) ?? 0,
    holes: nothree?.holes.get(round.id) ?? 0,
    from: nothree?.holesFrom.get(round.id) ?? '',
  };
  const moments = roundMoments(
    round,
    baseline,
    chanceWith(model, baseline),
    run,
  );
  return { moments, shot: shotOfTheRound(moments, round) };
}

export interface Stretch {
  kind: "birdies" | "oneputts";
  from: number;
  to: number;
  n: number;
}

/** Three under-par holes running is a birdie run. One-putts need four, since they come easier. */
export const STRETCH_MIN = { birdies: 3, oneputts: 4 } as const;

/**
 * The hot stretch of the round, in the order the holes were played. A birdie run wins over a
 * longer run of one-putts: it is the one you talk about. A chip-in breaks a one-putt run, since
 * nobody putted.
 */
export function hotStretch(round: Round): Stretch | null {
  const played = round.holes.filter((h) => h.putts.length || holedOut(h));
  const best = (
    kind: Stretch["kind"],
    hit: (h: Hole) => boolean,
  ): Stretch | null => {
    let top: Stretch | null = null;
    let start = 0;
    for (let i = 0; i <= played.length; i++) {
      if (i < played.length && hit(played[i])) continue;
      const n = i - start;
      if (n >= STRETCH_MIN[kind] && (!top || n > top.n)) {
        top = { kind, from: played[start].hole, to: played[i - 1].hole, n };
      }
      start = i + 1;
    }
    return top;
  };
  return (
    best("birdies", (h) => (holeVsPar(h) ?? 0) < 0) ??
    best("oneputts", (h) => h.putts.length === 1 && h.putts[0].made)
  );
}
