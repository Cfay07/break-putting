import { NAMED_NINES } from './builtInCourses';
import { expectedPutts, puttSG } from './sg';
import {
  breakBucket,
  breakDirsOf,
  holeVsPar,
  holedOut,
  slopeOf,
  type BreakBucket,
  type Hole,
  type Putt,
  GREEN_SPEEDS,
  type GreenSpeed,
  type Round,
} from './types';

export const BUCKETS = [
  { key: 'tapin', label: 'Tap-in ≤2', max: 2 },
  { key: 'b35', label: '3-5 ft', max: 5 },
  { key: 'b68', label: '6-8 ft', max: 8 },
  { key: 'b915', label: '9-15 ft', max: 15 },
  { key: 'b1630', label: '16-30 ft', max: 30 },
  { key: 'b3140', label: '31-40 ft', max: 40 },
  { key: 'b4150', label: '41-50 ft', max: 50 },
  { key: 'b5160', label: '51-60 ft', max: 60 },
  { key: 'b61', label: '61+ ft', max: Infinity },
] as const;

/** A lag putt counts as good if the leave is inside a tenth of the putt: 6 feet from 60, 4 from 40. */
export const LEAVE_STANDARD = 0.1;
export const LAG_FROM = 30;

export const SCORING_MIN = 3;
export const SCORING_MAX = 10;

export type BucketKey = (typeof BUCKETS)[number]['key'];

export function bucketOf(d: number): BucketKey {
  for (const b of BUCKETS) if (d <= b.max) return b.key;
  return 'b61';
}

export interface Tally {
  makes: number;
  attempts: number;
  sg: number;
  sgPutts: number;
  /** Expected putts summed over the attempts, so the band can show what it was worth. */
  xpSum: number;
}

export interface Pattern {
  high: number;
  low: number;
  online: number;
  short: number;
  good: number;
  long: number;
  push: number;
  pull: number;
  lip: number;
  decel: number;
  accel: number;
  /** Putts where commitment was said either way. Untouched putts are in neither. */
  committed: number;
  uncommitted: number;
  tagged: number;
  /**
   * Why misses finished high or low, from the tags that can say: the read against what it broke,
   * and the pace. Where a miss finished says what happened; these say why, when they can.
   */
  sideWhy: Record<
    'high' | 'low',
    { reads: number; tooMuch: number; tooLittle: number; paced: number; short: number; long: number }
  >;
  byBucket: Record<BucketKey, { high: number; low: number; online: number }>;
  /** Every tagged putt lands in exactly one break bucket, double breakers included. */
  byBreak: Record<BreakBucket, BreakTally>;
  /**
   * Makes and misses carrying a break tag, counted apart. A make rate built on misses alone
   * would read zero no matter how well you putt, so the table needs both before it can claim
   * anything.
   */
  breakMakes: number;
  breakMisses: number;
  uphill: BreakTally;
  downhill: BreakTally;
}

export interface BreakTally {
  attempts: number;
  makes: number;
  high: number;
  low: number;
  /** Total feet, so a row's make rate can be read next to the distance behind it. */
  feet: number;
}

export interface Stats {
  totalPutts: number;
  /** Putts that did not go in. The denominator for how much of the tagging is filled in. */
  missedPutts: number;
  holesPlayed: number;
  puttsPerHole: number;
  onePutts: number;
  twoPutts: number;
  threePlus: number;
  threePuttHoles: number[];
  buckets: Record<BucketKey, Tally>;
  scoring: Tally;
  avgLeave: number | null;
  avgLeavePct: number | null;
  lagAttempts: number;
  lagInside: number;
  lipOuts: number;
  sg: number;
  makesTotalFeet: number;
  gir: number;
  /**
   * On a hole hit in regulation the first putt's length IS the approach proximity, because that
   * is where the approach finished. Nothing new has to be tapped for this.
   */
  girProximity: number | null;
  girProximityMedian: number | null;
  girInside10: number;
  scoredHoles: number;
  pattern: Pattern;
}

function emptyTally(): Tally {
  return { makes: 0, attempts: 0, sg: 0, sgPutts: 0, xpSum: 0 };
}

function emptyBuckets(): Record<BucketKey, Tally> {
  return {
    tapin: emptyTally(),
    b35: emptyTally(),
    b68: emptyTally(),
    b915: emptyTally(),
    b1630: emptyTally(),
    b3140: emptyTally(),
    b4150: emptyTally(),
    b5160: emptyTally(),
    b61: emptyTally(),
  };
}

function emptyBreak(): BreakTally {
  return { attempts: 0, makes: 0, high: 0, low: 0, feet: 0 };
}

function emptyPattern(): Pattern {
  return {
    high: 0,
    low: 0,
    online: 0,
    short: 0,
    good: 0,
    long: 0,
    push: 0,
    pull: 0,
    lip: 0,
    decel: 0,
    accel: 0,
    committed: 0,
    uncommitted: 0,
    sideWhy: {
      high: { reads: 0, tooMuch: 0, tooLittle: 0, paced: 0, short: 0, long: 0 },
      low: { reads: 0, tooMuch: 0, tooLittle: 0, paced: 0, short: 0, long: 0 },
    },
    tagged: 0,
    breakMakes: 0,
    breakMisses: 0,
    byBreak: {
      lr: emptyBreak(),
      rl: emptyBreak(),
      double: emptyBreak(),
      straight: emptyBreak(),
    },
    uphill: emptyBreak(),
    downhill: emptyBreak(),
    byBucket: {
      tapin: { high: 0, low: 0, online: 0 },
      b35: { high: 0, low: 0, online: 0 },
      b68: { high: 0, low: 0, online: 0 },
      b915: { high: 0, low: 0, online: 0 },
      b1630: { high: 0, low: 0, online: 0 },
      b3140: { high: 0, low: 0, online: 0 },
      b4150: { high: 0, low: 0, online: 0 },
      b5160: { high: 0, low: 0, online: 0 },
      b61: { high: 0, low: 0, online: 0 },
    },
  };
}

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const v = [...xs].sort((a, b) => a - b);
  const mid = v.length >> 1;
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

export function pct(t: Tally): number | null {
  return t.attempts ? (t.makes / t.attempts) * 100 : null;
}

export function statsForHoles(holes: Hole[], baseline: [number, number][]): Stats {
  const played = holes.filter((h) => h.putts.length > 0);
  // A chip-in never touches the putting numbers, but it is still a green you missed, so it
  // belongs in the greens-in-regulation denominator.
  const chippedIn = holes.filter((h) => holedOut(h) && holeVsPar(h) !== undefined).length;
  const buckets = emptyBuckets();
  const pattern = emptyPattern();
  const scoring: Tally = emptyTally();
  const lagPutts: { d: number; leave: number }[] = [];

  let totalPutts = 0;
  let missedPutts = 0;
  let onePutts = 0;
  let twoPutts = 0;
  let threePlus = 0;
  let lipOuts = 0;
  let sg = 0;
  let makesTotalFeet = 0;
  let gir = 0;
  let scoredHoles = 0;
  const girLeaves: number[] = [];
  const threePuttHoles: number[] = [];

  for (const h of played) {
    const n = h.putts.length;
    totalPutts += n;
    if (n === 1) onePutts++;
    else if (n === 2) twoPutts++;
    else {
      threePlus++;
      threePuttHoles.push(h.hole);
    }

    sg += expectedPutts(baseline, h.putts[0].d) - n;

    if (h.putts[0].d >= LAG_FROM) {
      lagPutts.push({ d: h.putts[0].d, leave: n > 1 ? h.putts[1].d : 0 });
    }

    const vsPar = holeVsPar(h);
    if (vsPar !== undefined) {
      scoredHoles++;
      if (n - vsPar >= 2) {
        gir++;
        girLeaves.push(h.putts[0].d);
      }
    }

    for (const [i, p] of h.putts.entries()) {
      const b = bucketOf(p.d);
      const leave = p.made ? null : (h.putts[i + 1]?.d ?? null);
      const gained = puttSG(baseline, p.d, p.made, leave);
      buckets[b].attempts++;
      buckets[b].xpSum += expectedPutts(baseline, p.d);
      if (gained !== null) {
        buckets[b].sg += gained;
        buckets[b].sgPutts++;
      }
      if (p.made) {
        buckets[b].makes++;
        makesTotalFeet += p.d;
      } else {
        missedPutts++;
      }
      if (p.d >= SCORING_MIN && p.d <= SCORING_MAX) {
        scoring.attempts++;
        if (p.made) scoring.makes++;
        if (gained !== null) {
          scoring.sg += gained;
          scoring.sgPutts++;
        }
      }
      if (p.lip) {
        pattern.lip++;
        lipOuts++;
      }
      if (p.push) pattern.push++;
      if (p.pull) pattern.pull++;
      if (p.decel) pattern.decel++;
      if (p.accel) pattern.accel++;
      if (p.uncommitted === true) pattern.uncommitted++;
      if (p.uncommitted === false) pattern.committed++;
      if (p.missSide) {
        pattern[p.missSide]++;
        pattern.byBucket[b][p.missSide]++;
        pattern.tagged++;
        if (!p.made && p.missSide !== 'online') {
          const why = pattern.sideWhy[p.missSide];
          if (p.readAs !== undefined && p.brokeAs !== undefined) {
            why.reads++;
            if (p.readAs > p.brokeAs) why.tooMuch++;
            if (p.readAs < p.brokeAs) why.tooLittle++;
          } else if (p.readAs !== undefined) why.reads++;
          if (p.speed) {
            why.paced++;
            if (p.speed === 'short') why.short++;
            if (p.speed === 'long') why.long++;
          }
        }
      }
      if (p.speed) pattern[p.speed]++;
      const dirs = breakDirsOf(p);
      if (dirs.length) {
        if (p.made) pattern.breakMakes++;
        else pattern.breakMisses++;
      }
      const bucket = breakBucket(dirs);
      const slope = slopeOf(dirs);
      for (const t of [bucket ? pattern.byBreak[bucket] : null, slope ? pattern[slope] : null]) {
        if (!t) continue;
        t.attempts++;
        t.feet += p.d;
        if (p.made) t.makes++;
        else if (p.missSide === 'high') t.high++;
        else if (p.missSide === 'low') t.low++;
      }
    }
  }

  return {
    totalPutts,
    missedPutts,
    holesPlayed: played.length,
    puttsPerHole: played.length ? totalPutts / played.length : 0,
    onePutts,
    twoPutts,
    threePlus,
    threePuttHoles,
    buckets,
    scoring,
    avgLeave: lagPutts.length ? lagPutts.reduce((a, b) => a + b.leave, 0) / lagPutts.length : null,
    avgLeavePct: lagPutts.length ? (lagPutts.reduce((a, b) => a + b.leave / b.d, 0) / lagPutts.length) * 100 : null,
    lagAttempts: lagPutts.length,
    lagInside: lagPutts.filter((l) => l.leave <= l.d * LEAVE_STANDARD).length,
    lipOuts,
    sg,
    makesTotalFeet,
    gir,
    girProximity: girLeaves.length ? girLeaves.reduce((a, b) => a + b, 0) / girLeaves.length : null,
    // The median says more than the mean here: one 77 footer drags an average and leaves the
    // typical green untouched.
    girProximityMedian: median(girLeaves),
    girInside10: girLeaves.filter((d) => d <= 10).length,
    scoredHoles: scoredHoles + chippedIn,
    pattern,
  };
}

export function roundStats(round: Round, baseline: [number, number][]): Stats {
  return statsForHoles(round.holes, baseline);
}

export interface RoundPoint {
  round: Round;
  stats: Stats;
  /** Scales a round up to an eighteen-hole footing, so a nine counts double and so does a walk-in. */
  scale: number;
}

/** Holes you actually got to. A chip-in still counts as a hole played. */
export function holesPlayed(r: Round): number {
  return r.holes.filter((h) => h.putts.length > 0 || holedOut(h)).length;
}

/**
 * Measured off the holes played, not the holes you signed up for. Walking in after nine of a
 * declared eighteen is a nine-hole round whatever the setup screen said, and quoting it as a
 * full one drags every per-round average toward it.
 */
export function roundScale(r: Round): number {
  const played = holesPlayed(r);
  return played ? 18 / played : 1;
}

export interface Overall {
  rounds: number;
  pooled: Stats;
  /**
   * Strokes gained per bucket with nine-hole rounds doubled, so this column sums to the same
   * number the Averages card shows. The pooled buckets are raw and stay that way, because
   * make rates must not be double counted.
   */
  bucketSgPerRound: Record<BucketKey, number | null>;
  puttsPerRound: number | null;
  threePuttsPerRound: number | null;
  sgPerRound: number | null;
  scoringPct: number | null;
  girPerRound: number | null;
  points: RoundPoint[];
}

export function overall(rounds: Round[], baseline: [number, number][]): Overall {
  const points = rounds.map((round) => ({
    round,
    stats: roundStats(round, baseline),
    scale: roundScale(round),
  }));
  const pooled = statsForHoles(
    rounds.flatMap((r) => r.holes),
    baseline,
  );
  const n = points.length;
  const avg = (pick: (p: RoundPoint) => number) => (n ? points.reduce((s, p) => s + pick(p), 0) / n : null);

  const bucketSgPerRound = {} as Record<BucketKey, number | null>;
  for (const b of BUCKETS) {
    const any = points.some((p) => p.stats.buckets[b.key].sgPutts > 0);
    bucketSgPerRound[b.key] = any
      ? points.reduce((sum, p) => sum + p.stats.buckets[b.key].sg * p.scale, 0) / (n || 1)
      : null;
  }

  return {
    rounds: n,
    pooled,
    bucketSgPerRound,
    puttsPerRound: avg((p) => p.stats.totalPutts * p.scale),
    threePuttsPerRound: avg((p) => p.stats.threePlus * p.scale),
    sgPerRound: avg((p) => p.stats.sg * p.scale),
    scoringPct: pct(pooled.scoring),
    girPerRound: points.some((p) => p.stats.scoredHoles > 0) ? avg((p) => p.stats.gir * p.scale) : null,
    points,
  };
}

export interface MissShape {
  label: string;
  n: number;
  share: number;
}

/**
 * How concentrated the misses are. A player with one mechanical fault puts half their misses in
 * a single shape; scattered misses mean there is no one thing to train, which is worth saying
 * before any drill gets prescribed.
 */
export function missShapes(rounds: Round[]): MissShape[] {
  const counts = new Map<string, number>();
  let total = 0;
  const SIDE: Record<string, string> = { high: 'High', low: 'Low', online: 'On line' };
  const PACE: Record<string, string> = { short: 'short', good: 'right pace', long: 'long' };
  for (const r of rounds) {
    for (const h of r.holes) {
      for (const p of h.putts) {
        if (p.made || p.d < SCORING_MIN || !p.missSide || !p.speed) continue;
        const label = `${SIDE[p.missSide]} and ${PACE[p.speed]}`;
        counts.set(label, (counts.get(label) ?? 0) + 1);
        total++;
      }
    }
  }
  return [...counts.entries()].map(([label, n]) => ({ label, n, share: n / total })).sort((a, b) => b.n - a.n);
}

/** Round-to-round spread of strokes gained. Two players can share a mean and not a game. */
export function volatility(rounds: Round[], baseline: [number, number][]) {
  const per = rounds.map((r) => roundStats(r, baseline).sg * roundScale(r));
  if (per.length < 3) return null;
  const mean = per.reduce((a, b) => a + b, 0) / per.length;
  const sd = Math.sqrt(per.reduce((s, v) => s + (v - mean) ** 2, 0) / (per.length - 1));
  return { rounds: per.length, mean, sd, best: Math.max(...per), worst: Math.min(...per) };
}

export interface MissAnatomy {
  /** Misses carrying both a side and a pace, so each one can be classified. */
  judged: number;
  lineWrong: number;
  paceWrong: number;
  bothWrong: number;
  lineOnly: number;
  paceOnly: number;
  lipOut: number;
}

/**
 * Why a miss missed, measured on misses only.
 *
 * The first cut of this counted holed putts too and came out barely different from the make
 * rate: from three to six feet he holes 48% and it read 52%, because a short miss is almost
 * never tagged on line. A stat that shadows an existing stat is not a stat. Restricted to
 * misses it answers the question the make rate cannot: when it did not go in, was it the read
 * or the stroke.
 *
 * Both halves can be wrong at once, so lineWrong and paceWrong overlap by design.
 */
export function missAnatomy(rounds: Round[]): MissAnatomy {
  const out: MissAnatomy = {
    judged: 0,
    lineWrong: 0,
    paceWrong: 0,
    bothWrong: 0,
    lineOnly: 0,
    paceOnly: 0,
    lipOut: 0,
  };
  for (const r of rounds) {
    for (const h of r.holes) {
      for (const p of h.putts) {
        if (p.made || p.d < SCORING_MIN || !p.missSide || !p.speed) continue;
        out.judged++;
        const line = p.missSide !== 'online';
        const pace = p.speed !== 'good';
        if (line) out.lineWrong++;
        if (pace) out.paceWrong++;
        if (line && pace) out.bothWrong++;
        else if (line) out.lineOnly++;
        else if (pace) out.paceOnly++;
        else out.lipOut++;
      }
    }
  }
  return out;
}

export type MissCell = `${'low' | 'online' | 'high'}-${'long' | 'good' | 'short'}`;

/**
 * Where tagged misses finished, side by pace, on the same misses missAnatomy judges, so the grid
 * and the two headline numbers above it always add up to the same total. On line at the right
 * pace is a lip-out.
 */
export function missGrid(rounds: Round[]): { judged: number; cells: Record<MissCell, number> } {
  const cells = {} as Record<MissCell, number>;
  for (const side of ['low', 'online', 'high'] as const)
    for (const pace of ['long', 'good', 'short'] as const) cells[`${side}-${pace}`] = 0;
  let judged = 0;
  for (const r of rounds)
    for (const h of r.holes)
      for (const p of h.putts) {
        if (p.made || p.d < SCORING_MIN || !p.missSide || !p.speed) continue;
        cells[`${p.missSide}-${p.speed}`]++;
        judged++;
      }
  return { judged, cells };
}

export interface LagSave {
  /** Every first putt from the lag line out, holed ones included. */
  lags: number;
  /** Holed, or finished inside a tenth of the putt: 4 ft from 40, 7 from 70. */
  good: number;
  /** The rest: lags that left a real second putt. */
  comebacks: number;
  /** Of those, the ones still holed in two. */
  comebacksHoled: number;
  avgComeback: number | null;
  /** Three-putts by where the first putt came from. */
  bySource: { label: string; holes: number; threePutts: number }[];
}

export function lagSaves(rounds: Round[]): LagSave {
  const bands: { label: string; max: number }[] = [
    { label: 'Inside 10 ft', max: 10 },
    { label: '11-25 ft', max: 25 },
    { label: '26-40 ft', max: 40 },
    { label: '41+ ft', max: Infinity },
  ];
  const bySource = bands.map((b) => ({ label: b.label, holes: 0, threePutts: 0 }));
  let lags = 0;
  let good = 0;
  let comebacksHoled = 0;
  const comebackLeaves: number[] = [];

  for (const r of rounds) {
    for (const h of r.holes) {
      if (!h.putts.length) continue;
      const first = h.putts[0];
      const band = bands.findIndex((b) => first.d <= b.max);
      if (band >= 0) {
        bySource[band].holes++;
        if (h.putts.length >= 3) bySource[band].threePutts++;
      }
      if (first.d < LAG_FROM) continue;
      lags++;
      // Holing the lag is the best lag there is, so it counts as a good one rather than leaving
      // the count, which shrank the denominator and quietly inflated the trouble rate.
      if (first.made) {
        good++;
        continue;
      }
      const leave = h.putts[1]?.d;
      if (leave === undefined) continue;
      // Judged against its own length: a 4 footer is a fine leave from 40 and a poor one from 30.
      if (leave <= first.d * LEAVE_STANDARD) {
        good++;
        continue;
      }
      comebackLeaves.push(leave);
      if (h.putts.length === 2) comebacksHoled++;
    }
  }

  return {
    lags,
    good,
    comebacks: comebackLeaves.length,
    comebacksHoled,
    avgComeback: comebackLeaves.length ? comebackLeaves.reduce((a, b) => a + b, 0) / comebackLeaves.length : null,
    bySource: bySource.filter((b) => b.holes > 0),
  };
}

export interface SpeedSplit {
  speed: GreenSpeed;
  rounds: number;
  putts: number;
  threePlus: number;
  sg: number;
  /** Tagged misses that had a side, so the high share can be read honestly. */
  sided: number;
  high: number;
  /** Tagged misses that had a pace on them. Green speed shows up here most of all. */
  paced: number;
  short: number;
  /** Make rate from three to ten feet, the range that decides a score. */
  scoring: Tally;
  /** Average leave on lag putts, and how many there were to average over. */
  avgLeave: number | null;
  lagAttempts: number;
}

/**
 * Rounds grouped by how the greens rolled. The point is the comparison: a high-side miss on
 * quick greens and one on slow greens are different problems, and pooled they cancel.
 */
export function byGreenSpeed(rounds: Round[], baseline: [number, number][]): SpeedSplit[] {
  return GREEN_SPEEDS.map((speed) => {
    const rs = rounds.filter((r) => r.greenSpeed === speed);
    if (!rs.length) return null;
    const scaled = rs.map((r) => ({ s: roundStats(r, baseline), k: roundScale(r) }));
    const per = (pick: (x: (typeof scaled)[number]) => number) =>
      scaled.reduce((sum, x) => sum + pick(x), 0) / rs.length;
    const pooled = statsForHoles(
      rs.flatMap((r) => r.holes),
      baseline,
    );
    return {
      speed,
      rounds: rs.length,
      putts: per((x) => x.s.totalPutts * x.k),
      threePlus: per((x) => x.s.threePlus * x.k),
      sg: per((x) => x.s.sg * x.k),
      sided: pooled.pattern.high + pooled.pattern.low,
      high: pooled.pattern.high,
      paced: pooled.pattern.short + pooled.pattern.long,
      short: pooled.pattern.short,
      scoring: pooled.scoring,
      avgLeave: pooled.avgLeave,
      lagAttempts: pooled.lagAttempts,
    };
  }).filter((x): x is SpeedSplit => x !== null);
}

export interface CourseSplit {
  label: string;
  lastPlayed: string;
  rounds: number;
  putts: number;
  threePlus: number;
  sg: number;
}

/**
 * Courses get typed a dozen ways. "Ives Grove" and "Ives Grove Golf Links" are one place, so
 * grouping ignores the club-type suffix and the casing, while the label keeps the fuller name.
 */
export function courseKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/\b(golf|links|course|club|country|cc|gc|g\.?c\.?)\b/g, '')
    .replace(/[^a-z0-9]/g, '');
}

/** "Ives Grove (Blue/Red)", or "Ives Grove (9)" when you played fewer than eighteen. */
/**
 * The nines worth naming with the course. Older rounds split a combo tee at its slash and stored
 * "Black / Gold" as two nines; when the "nines" are just the tee again, they are the tee.
 */
export function ninesOf(r: Round): string {
  const nines = [r.firstNine, r.secondNine].filter(Boolean).join('/');
  if (!nines) return '';
  const flat = (x: string) => x.replace(/\s+/g, '').toLowerCase();
  if (r.tee && flat(r.tee) === flat(nines) && !NAMED_NINES.has(r.courseId ?? '')) return '';
  return nines;
}

export function courseLabel(r: Round): string {
  const parts = [r.course?.trim() || 'Course not named'];
  const nines = ninesOf(r);
  if (nines) parts.push(`(${nines})`);
  const played = holesPlayed(r);
  if (played && played < 18) parts.push(`(${played})`);
  return parts.join(' ');
}

/** Every course layout played, with the numbers put on an eighteen-hole footing. */
export function byCourse(rounds: Round[], baseline: [number, number][]): CourseSplit[] {
  // Group on the course alone. Keying on the nines and the hole count as well split a home
  // course into a row per tee combination, so the place played most often looked like four
  // different courses and none of them ranked high enough to show.
  const groups = new Map<string, Round[]>();
  for (const r of rounds) {
    const key = courseKey(r.course ?? '');
    groups.set(key, [...(groups.get(key) ?? []), r]);
  }

  return (
    [...groups.entries()]
      .map(([, rs]) => {
        // the fullest spelling of the name wins the label
        const best = rs.reduce((a, b) => ((b.course ?? '').length > (a.course ?? '').length ? b : a));
        const label = best.course?.trim() || 'Course not named';
        const n = rs.length;
        // Each round carries its own scale, so a group holding both a full eighteen and a
        // walk-in after nine still averages to an eighteen-hole number.
        const scaled = rs.map((r) => ({ s: roundStats(r, baseline), k: roundScale(r) }));
        const per = (pick: (x: (typeof scaled)[number]) => number) => scaled.reduce((sum, x) => sum + pick(x), 0) / n;
        const lastPlayed = rs.reduce((a, b) => (b.date > a.date ? b : a)).date;
        return {
          label,
          lastPlayed,
          rounds: n,
          putts: per((x) => x.s.totalPutts * x.k),
          threePlus: per((x) => x.s.threePlus * x.k),
          sg: per((x) => x.s.sg * x.k),
        };
      })
      // most played first, then most recent, so a hundred one-off courses do not crowd out
      // the ones you actually have data on
      .sort((a, b) => b.rounds - a.rounds || b.lastPlayed.localeCompare(a.lastPlayed))
  );
}

export function allPutts(rounds: Round[]): Putt[] {
  return rounds.flatMap((r) => r.holes.flatMap((h) => h.putts));
}

/** Below this many sided misses the split is noise, not a lean. */
export const MIN_SIDED_MISSES = 8;
/**
 * Putts from one round are not independent: same greens, same day, same speed. A genuine
 * tendency has to show up across rounds, so a call needs breadth as well as volume.
 */
export const MIN_TAGGED_ROUNDS = 5;

export interface ReadBias {
  high: number;
  low: number;
  online: number;
  side: 'high' | 'low' | null;
  /** Share of sided misses that went to the leading side, 0.5 to 1. */
  lean: number;
  /** How far off an even split, in standard errors. Two is the line. */
  z: number;
  verdict: 'thin' | 'leaning' | 'read' | 'stroke';
  onlineShare: number | null;
  /** How many separate rounds the tags came from. */
  rounds: number;
}

/**
 * Misses piled on one side of the hole are a read, misses scattered both ways are a stroke.
 * Different problem, different practice, so the split is worth calling rather than just counting.
 */
export function readBias(p: Pattern, taggedRounds = 1): ReadBias {
  const sided = p.high + p.low;
  const misses = sided + p.online;
  const lean = sided ? Math.max(p.high, p.low) / sided : 0.5;
  const z = sided ? (2 * lean - 1) * Math.sqrt(sided) : 0;
  return {
    high: p.high,
    low: p.low,
    online: p.online,
    side: !sided || p.high === p.low ? null : p.high > p.low ? 'high' : 'low',
    lean,
    z,
    verdict:
      sided < MIN_SIDED_MISSES ? 'thin' : z < 2 ? 'stroke' : taggedRounds < MIN_TAGGED_ROUNDS ? 'leaning' : 'read',
    rounds: taggedRounds,
    onlineShare: misses ? p.online / misses : null,
  };
}

export interface GreenSide {
  holes: number;
  putts: number;
  puttsPerHole: number;
  /** Median length of the first putt. Median, not mean, because one 60-footer skews it. */
  firstPutt: number;
  onePutts: number;
  onePuttPct: number;
  attempts: number;
  makes: number;
  /** Makes your own rates from these very distances predict. */
  expected: number;
  /** Actual minus expected. Positive is better than your own normal. */
  delta: number;
  /** Standard error on the delta, so noise can be called noise. */
  se: number;
}

export interface GreenSplit {
  hit: GreenSide;
  missed: GreenSide;
}

/**
 * Putting on holes where the green was hit against holes where it was missed.
 *
 * A tour baseline would poison this: missing a green leaves you short putts, and anyone who
 * putts worse than tour from short range looks like they crumble under scramble pressure when
 * they only ever had a short-putt problem. So each side is measured against your own make rate
 * from the same distances, which cancels that out and leaves only the difference between the
 * two situations.
 */
export function splitByGreen(rounds: Round[]): GreenSplit | null {
  const hit: Hole[] = [];
  const missed: Hole[] = [];

  for (const r of rounds) {
    for (const h of r.holes) {
      if (!h.putts.length) continue;
      const vsPar = holeVsPar(h);
      if (vsPar === undefined) continue;
      (h.putts.length - vsPar >= 2 ? hit : missed).push(h);
    }
  }
  if (!hit.length || !missed.length) return null;

  const rate = ownRates([...hit, ...missed]);
  return { hit: greenSide(hit, rate), missed: greenSide(missed, rate) };
}

function ownRates(holes: Hole[]): Record<BucketKey, number | null> {
  const made = emptyBuckets();
  for (const h of holes) {
    for (const p of h.putts) {
      const b = bucketOf(p.d);
      made[b].attempts++;
      if (p.made) made[b].makes++;
    }
  }
  const out = {} as Record<BucketKey, number | null>;
  for (const b of BUCKETS) {
    const t = made[b.key];
    out[b.key] = t.attempts ? t.makes / t.attempts : null;
  }
  return out;
}

function greenSide(holes: Hole[], rate: Record<BucketKey, number | null>): GreenSide {
  const firsts = holes.map((h) => h.putts[0].d).sort((a, b) => a - b);
  let putts = 0;
  let onePutts = 0;
  let attempts = 0;
  let makes = 0;
  let expected = 0;
  let variance = 0;

  for (const h of holes) {
    putts += h.putts.length;
    if (h.putts.length === 1) onePutts++;
    for (const p of h.putts) {
      const r = rate[bucketOf(p.d)];
      if (r === null) continue;
      attempts++;
      if (p.made) makes++;
      expected += r;
      variance += r * (1 - r);
    }
  }

  return {
    holes: holes.length,
    putts,
    puttsPerHole: putts / holes.length,
    firstPutt: firsts[Math.floor(firsts.length / 2)],
    onePutts,
    onePuttPct: (onePutts / holes.length) * 100,
    attempts,
    makes,
    expected,
    delta: makes - expected,
    se: Math.sqrt(variance),
  };
}

/**
 * A leave that is wildly longer than the putt it came from is a mistyped distance. A leave that
 * is merely longer is golf: blow a six-footer down a fast slope and ten feet past is an ordinary
 * Tuesday. The old rule flagged anything that failed to get closer, which called a normal
 * downhill miss an error.
 *
 * So this only speaks up when the leave is both several times the original and a long way past
 * it in absolute terms, which no stroke produces and a slipped decimal does. Surfaced rather
 * than silently corrected, because only the player knows the real number.
 */
/** A leave has to be this many times the putt, and this many feet longer, before it is doubted. */
const SUSPECT_RATIO = 2.5;
const SUSPECT_GAP = 8;

export function suspectHoles(round: Round): { hole: number; from: number; to: number }[] {
  const out: { hole: number; from: number; to: number }[] = [];
  for (const h of round.holes) {
    for (let i = 0; i < h.putts.length - 1; i++) {
      const from = h.putts[i].d;
      const to = h.putts[i + 1].d;
      if (to > from * SUSPECT_RATIO && to - from >= SUSPECT_GAP) {
        out.push({ hole: h.hole, from, to });
      }
    }
  }
  return out;
}

/** A strike row needs this many putts before its numbers are worth printing. */
export const MIN_STRIKE = 20;
/** Feet bands for a player's own make rate, so a strike is judged against putts of the same length. */
const STRIKE_BANDS = [3, 6, 10, 15, 25, Infinity];
const strikeBand = (d: number) => STRIKE_BANDS.findIndex((max) => d <= max);

export interface StrikeRow {
  key: 'centre' | 'toe' | 'heel';
  label: string;
  putts: number;
  makes: number;
  /**
   * What your own make rate at each putt's length says you would have holed. Raw make rates lied:
   * toe strikes read 40% against 28% for the middle off ten putts that happened to be short.
   */
  expected: number | null;
  /** Leave as a share of the putt, so a 40 footer and a 6 footer can sit in one column. */
  leavePct: number | null;
  avgLeave: number | null;
  /** Misses, and how many of them finished short, long, or at the right pace, as tagged. */
  missed: number;
  short: number;
  long: number;
  pace: number;
}

/**
 * Where on the face it came off, against what the ball then did. Strike has fed the blame
 * triangle and one row of Form since it was added and never had a panel of its own, so the
 * obvious question went unasked: does catching it out the toe cost you distance control?
 */
/** Each round with strike tagged, oldest first: how many came off the middle out of how many tagged. */
export function strikeByRound(rounds: Round[]): { id: string; date: string; middle: number; tagged: number }[] {
  return rounds
    .filter((r) => r.finished)
    .map((r) => {
      const ps = r.holes.flatMap((h) => h.putts).filter((p) => p.strike);
      return { id: r.id, date: r.date, middle: ps.filter((p) => p.strike === 'centre').length, tagged: ps.length };
    })
    .filter((r) => r.tagged > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
}

export function byStrike(rounds: Round[]): StrikeRow[] {
  type Acc = {
    putts: number;
    makes: number;
    leaves: number[];
    ratios: number[];
    short: number;
    long: number;
    pace: number;
  };
  const fresh = (): Acc => ({ putts: 0, makes: 0, leaves: [], ratios: [], short: 0, long: 0, pace: 0 });
  const acc: Record<string, Acc> = { centre: fresh(), toe: fresh(), heel: fresh() };

  // Usual comes only from rounds where strike was tagged, so the comparison is the same putter and
  // the same stretch of your putting, not every putt you have ever logged.
  const rate = STRIKE_BANDS.map(() => ({ made: 0, tried: 0 }));
  for (const r of rounds) {
    if (!r.finished || !r.holes.some((h) => h.putts.some((p) => p.strike))) continue;
    for (const hole of r.holes)
      for (const p of hole.putts) {
        const b = rate[strikeBand(p.d)];
        b.tried++;
        if (p.made) b.made++;
      }
  }
  const expectedOf: Record<string, number> = { centre: 0, toe: 0, heel: 0 };

  for (const r of rounds) {
    if (!r.finished) continue;
    for (const hole of r.holes) {
      hole.putts.forEach((p, i) => {
        if (!p.strike) return;
        const b = rate[strikeBand(p.d)];
        expectedOf[p.strike] += b.tried ? b.made / b.tried : 0;
        const a = acc[p.strike];
        a.putts++;
        if (p.made) {
          a.makes++;
          return;
        }
        if (p.speed === 'short') a.short++;
        else if (p.speed === 'long') a.long++;
        else if (p.speed === 'good') a.pace++;
        const leave = hole.putts[i + 1]?.d;
        if (leave === undefined || !p.d) return;
        a.leaves.push(leave);
        a.ratios.push((leave / p.d) * 100);
      });
    }
  }

  const mean = (xs: number[]) => (xs.length ? xs.reduce((x, y) => x + y, 0) / xs.length : null);
  return (['centre', 'toe', 'heel'] as const)
    .map((key) => {
      const a = acc[key];
      return {
        key,
        label: key === 'centre' ? 'Middle' : key === 'toe' ? 'Toe' : 'Heel',
        putts: a.putts,
        makes: a.makes,
        expected: a.putts >= MIN_STRIKE ? expectedOf[key] : null,
        leavePct: a.ratios.length >= MIN_STRIKE ? mean(a.ratios) : null,
        avgLeave: a.leaves.length >= MIN_STRIKE ? mean(a.leaves) : null,
        missed: a.putts - a.makes,
        short: a.short,
        long: a.long,
        pace: a.pace,
      };
    })
    .filter((r) => r.putts > 0);
}
