import type { TeamPracticeRow } from './feed';
import type { TeamRound } from './teams';

export type Window = 'week' | 'month' | 'season' | 'all';

export const WINDOWS: { key: Window; label: string }[] = [
  { key: 'week', label: '7 days' },
  { key: 'month', label: '30 days' },
  { key: 'season', label: 'Season' },
];

const DAY = 86_400_000;
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);

/**
 * The season starts August 1: college golf runs fall into spring, so January is the same season
 * as October.
 */
export function seasonStart(now: number): string {
  const d = new Date(now);
  const year = d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1;
  return `${year}-08-01`;
}

/** [from, to) as dates. The previous window is the same length right before it, for movement. */
export function windowRange(w: Window, now: number): { from: string; prevFrom: string | null } {
  if (w === 'week') return { from: iso(now - 7 * DAY), prevFrom: iso(now - 14 * DAY) };
  if (w === 'month') return { from: iso(now - 30 * DAY), prevFrom: iso(now - 60 * DAY) };
  if (w === 'season') return { from: seasonStart(now), prevFrom: null };
  return { from: '0000-01-01', prevFrom: null };
}

type Hole = NonNullable<TeamRound['detail']>[number];

export interface BoardDef {
  key: string;
  label: string;
  /** What the number is, said once under the board. */
  says: string;
  /** Under the leader's number: what it measures, in a few words. */
  unit: string;
  lowBetter: boolean;
  kind: 'rounds' | 'practice';
  /** The value and what it stands on, or null when there is not enough to rank. */
  score: (rounds: TeamRound[], practice: TeamPracticeRow[]) => { v: number; n: string } | null;
  fmt: (v: number) => string;
}

const holesOf = (rs: TeamRound[]) => rs.flatMap((r) => r.detail ?? []).filter((h) => h.p > 0);
const pctText = (v: number) => `${Math.round(v * 100)}%`;

/** Putts or holes behind a rate before it is ranked. Fewer and one lucky day leads the team. */
const MIN_TRIES = 8;

function rate(holes: Hole[], inBand: (h: Hole) => boolean, good: (h: Hole) => boolean) {
  const band = holes.filter((h) => h.d !== null && inBand(h));
  if (band.length < MIN_TRIES) return null;
  return { v: band.filter(good).length / band.length, n: `${band.filter(good).length} of ${band.length}` };
}

/**
 * The same mistake Bleed uses: three putts or more, or a first putt missed from six feet or
 * closer. The hole detail a teammate shares holds only the first putt, which is all a two-putt
 * needs to tell.
 */
export const mistakeOn = (h: Hole) => h.p >= 3 || (h.p === 2 && h.d !== null && h.d <= 6);

/** Par or better on the hole right after a mistake, round by round so one round never runs into the next. */
export function bounceBack(rounds: TeamRound[]) {
  let n = 0;
  let good = 0;
  for (const r of rounds) {
    const holes = (r.detail ?? []).filter((h) => h.v !== null && h.p > 0).sort((a, b) => a.h - b.h);
    for (let i = 0; i < holes.length - 1; i++) {
      if (!mistakeOn(holes[i])) continue;
      n++;
      if (holes[i + 1].v! <= 0) good++;
    }
  }
  return { n, good };
}

/** A gap with nothing logged longer than this ends one sitting and starts the next. */
export const IDLE_MS = 10 * 60_000;

/**
 * Minutes practiced, from when each set opened to when it was saved. Two sets inside ten minutes
 * of each other are one sitting and the gap between them counts. A longer gap is cut, and one set
 * counts a minute a putt at most, or ten minutes, so a drill screen left open counts for nothing.
 */
export function timePracticed(sets: TeamPracticeRow[]): { minutes: number; sittings: number } {
  const spans = sets
    .filter((s) => s.started_at && s.ended_at)
    .map((s) => {
      const a = Date.parse(s.started_at!);
      const b = Date.parse(s.ended_at!);
      return [a, Math.max(a, Math.min(b, a + Math.max(IDLE_MS, s.attempts * 60_000)))] as const;
    })
    .filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b))
    .sort((x, y) => x[0] - y[0]);
  let ms = 0;
  let sittings = 0;
  let end = -Infinity;
  for (const [a, b] of spans) {
    if (a - end > IDLE_MS) {
      sittings++;
      ms += b - a;
    } else if (b > end) ms += b - end;
    end = Math.max(end, b);
  }
  return { minutes: Math.round(ms / 60_000), sittings };
}

export const fmtMinutes = (m: number) => (m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`);

/**
 * Ranked only on what this app knows and every other golf app does not. Putts per round is the
 * obvious board and the wrong one: it rewards missing greens.
 */
export const BOARDS: BoardDef[] = [
  {
    key: 'six',
    label: 'Six-footers',
    says: 'First putts from 5 to 7 feet that went in.',
    unit: 'Holed from 6 ft',
    lowBetter: false,
    kind: 'rounds',
    score: (rs) =>
      rate(
        holesOf(rs),
        (h) => h.d! >= 5 && h.d! <= 7,
        (h) => h.p === 1,
      ),
    fmt: pctText,
  },
  {
    key: 'bounce',
    label: 'Bounce-back',
    says: 'Par or better on the hole right after a three-putt or a missed short one.',
    unit: 'Par after a mistake',
    lowBetter: false,
    kind: 'rounds',
    score: (rs) => {
      const { n, good } = bounceBack(rs);
      if (n < MIN_TRIES) return null;
      return { v: good / n, n: `${good} of ${n}` };
    },
    fmt: pctText,
  },
  {
    key: 'lag',
    label: 'Lag',
    says: 'First putts from 30 feet and out finished in two or fewer.',
    unit: 'Two putts from 30 ft+',
    lowBetter: false,
    kind: 'rounds',
    score: (rs) =>
      rate(
        holesOf(rs),
        (h) => h.d! >= 30,
        (h) => h.p <= 2,
      ),
    fmt: pctText,
  },
  {
    key: 'test',
    label: 'Test',
    says: 'Best weekly test score, out of 18.',
    unit: 'Best weekly test',
    lowBetter: false,
    kind: 'practice',
    score: (_, ps) => {
      const tests = ps.filter((p) => p.kind === 'test' && p.attempts > 0);
      if (!tests.length) return null;
      const best = Math.max(...tests.map((t) => t.made));
      return { v: best, n: `${tests.length} ${tests.length === 1 ? 'test' : 'tests'}` };
    },
    fmt: (v) => `${v}/18`,
  },
  {
    key: 'time',
    label: 'Time practiced',
    says: 'Clock runs from the first putt you log in a session to the last. Any gap over 10 minutes with nothing logged is cut out, so leaving the app open counts for nothing.',
    unit: 'Practiced',
    lowBetter: false,
    kind: 'practice',
    score: (_, ps) => {
      const { minutes, sittings } = timePracticed(ps);
      if (!minutes) return null;
      return { v: minutes, n: `${sittings} ${sittings === 1 ? 'session' : 'sessions'}` };
    },
    fmt: fmtMinutes,
  },
  {
    key: 'improved',
    label: 'Most improved',
    says: 'Strokes gained per 18 in your newer rounds in the window against your earlier ones.',
    unit: 'SG jump / rd',
    lowBetter: false,
    kind: 'rounds',
    score: (rs) => {
      const valid = rs
        .filter((r) => r.played_on && r.sg !== null && (r.holes_played ?? 0) > 0)
        .sort((a, b) => a.played_on!.localeCompare(b.played_on!));
      if (valid.length < 3) return null;
      const split = Math.floor(valid.length / 2);
      const early = valid.slice(0, split);
      const late = valid.slice(split);
      const per18 = (xs: TeamRound[]) => {
        const h = xs.reduce((s, r) => s + r.holes_played!, 0);
        return h > 0 ? (xs.reduce((s, r) => s + r.sg!, 0) / h) * 18 : 0;
      };
      const delta = per18(late) - per18(early);
      return { v: delta, n: `${late.length} new vs ${early.length} prior` };
    },
    fmt: (v) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}`,
  },
];

export interface BoardRow {
  user: string;
  value: { v: number; n: string } | null;
  place: number | null;
  /** Places climbed since the window before. Null with no earlier window or no earlier place. */
  moved: number | null;
  /** Nothing at all in the window, as against too little to rank. */
  empty: boolean;
}

function rank(
  def: BoardDef,
  players: string[],
  rounds: TeamRound[],
  practice: TeamPracticeRow[],
  from: string,
  to: string,
  tournament: boolean,
) {
  const inR = rounds.filter(
    (r) => r.played_on && r.played_on >= from && r.played_on < to && (!tournament || r.competitive),
  );
  const inP = practice.filter((p) => p.played_on >= from && p.played_on < to);
  const scored = players.map((user) => ({
    user,
    empty: def.kind === 'rounds' ? !inR.some((r) => r.user_id === user) : !inP.some((p) => p.user_id === user),
    value: def.score(
      inR.filter((r) => r.user_id === user),
      inP.filter((p) => p.user_id === user),
    ),
  }));
  const ranked = scored
    .filter((s) => s.value)
    .sort((a, b) => (def.lowBetter ? a.value!.v - b.value!.v : b.value!.v - a.value!.v));
  // Ties share a place, like a leaderboard on tour: T2, T2, 4.
  const places = new Map<string, number>();
  ranked.forEach((s, i) => {
    const prev = ranked[i - 1];
    places.set(s.user, prev && prev.value!.v === s.value!.v ? places.get(prev.user)! : i + 1);
  });
  return { scored, places };
}

export function board(
  def: BoardDef,
  players: string[],
  rounds: TeamRound[],
  practice: TeamPracticeRow[],
  w: Window,
  tournament: boolean,
  now = Date.now(),
): BoardRow[] {
  const { from, prevFrom } = windowRange(w, now);
  const end = iso(now + DAY);
  const cur = rank(def, players, rounds, practice, from, end, tournament);
  const prev = prevFrom ? rank(def, players, rounds, practice, prevFrom, from, tournament) : null;
  return cur.scored
    .map(({ user, value, empty }) => {
      const place = cur.places.get(user) ?? null;
      const before = prev?.places.get(user) ?? null;
      return { user, value, place, empty, moved: place !== null && before !== null ? before - place : null };
    })
    .sort((a, b) => (a.place ?? 999) - (b.place ?? 999));
}

/** Monday YYYY-MM-DD in UTC for a timestamp. */
export function mondayOf(now: number): string {
  const d = new Date(now);
  const day = (d.getUTCDay() + 6) % 7;
  const mon = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day);
  return iso(mon);
}

function addDaysIso(dateIso: string, days: number): string {
  const t = Date.parse(`${dateIso}T00:00:00Z`) + days * DAY;
  return iso(t);
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  }
  return h >>> 0;
}

const CROWN_ROTATION = ['six', 'bounce', 'lag', 'test', 'time'] as const;

/** Sprint score for a 7-day Monday–Sunday challenge (requires 4 tries on rate boards so 1–2 rounds qualify). */
function sprintScore(key: string, rs: TeamRound[], ps: TeamPracticeRow[]): { v: number; n: string } | null {
  if (key === 'six') {
    const band = holesOf(rs).filter((h) => h.d !== null && h.d >= 5 && h.d <= 7);
    if (band.length < 4) return null;
    const good = band.filter((h) => h.p === 1).length;
    return { v: good / band.length, n: `${good} of ${band.length}` };
  }
  if (key === 'bounce') {
    const { n, good } = bounceBack(rs);
    if (n < 3) return null;
    return { v: good / n, n: `${good} of ${n}` };
  }
  if (key === 'lag') {
    const band = holesOf(rs).filter((h) => h.d !== null && h.d >= 30);
    if (band.length < 4) return null;
    const good = band.filter((h) => h.p <= 2).length;
    return { v: good / band.length, n: `${good} of ${band.length}` };
  }
  const def = BOARDS.find((b) => b.key === key);
  return def ? def.score(rs, ps) : null;
}

export interface CrownLeader {
  user: string;
  formatted: string;
  detail: string;
  tied: boolean;
}

export interface WeeklyCrownState {
  def: BoardDef;
  monday: string;
  daysLeft: number;
  leader: CrownLeader | null;
  lastWeekDef: BoardDef;
  lastWeekWinner: CrownLeader | null;
}

function topInSpan(
  def: BoardDef,
  players: string[],
  rounds: TeamRound[],
  practice: TeamPracticeRow[],
  from: string,
  to: string,
): CrownLeader | null {
  const inR = rounds.filter((r) => r.played_on && r.played_on >= from && r.played_on < to);
  const inP = practice.filter((p) => p.played_on >= from && p.played_on < to);
  const scored = players
    .map((user) => ({
      user,
      val: sprintScore(
        def.key,
        inR.filter((r) => r.user_id === user),
        inP.filter((p) => p.user_id === user),
      ),
    }))
    .filter((x): x is { user: string; val: { v: number; n: string } } => x.val !== null)
    .sort((a, b) => (def.lowBetter ? a.val.v - b.val.v : b.val.v - a.val.v));
  if (!scored.length) return null;
  const best = scored[0];
  const tied = scored.length > 1 && scored[1].val.v === best.val.v;
  return {
    user: best.user,
    formatted: def.fmt(best.val.v),
    detail: best.val.n,
    tied,
  };
}

/**
 * Monday–Sunday Weekly Crown: picks one challenge per week, resets Monday morning so nobody stays
 * buried, and crowns last week's winner.
 */
export function weeklyCrown(
  players: string[],
  rounds: TeamRound[],
  practice: TeamPracticeRow[],
  now = Date.now(),
): WeeklyCrownState {
  const monday = mondayOf(now);
  const nextMonday = addDaysIso(monday, 7);
  const prevMonday = addDaysIso(monday, -7);

  const weekIdx = Math.floor(Date.parse(`${monday}T00:00:00Z`) / (7 * DAY));
  const curKey = CROWN_ROTATION[((weekIdx % CROWN_ROTATION.length) + CROWN_ROTATION.length) % CROWN_ROTATION.length];
  const prevKey =
    CROWN_ROTATION[(((weekIdx - 1) % CROWN_ROTATION.length) + CROWN_ROTATION.length) % CROWN_ROTATION.length];

  const def = BOARDS.find((b) => b.key === curKey)!;
  const lastWeekDef = BOARDS.find((b) => b.key === prevKey)!;
  const d = new Date(now);
  const dayOfWk = (d.getUTCDay() + 6) % 7; // 0 Mon .. 6 Sun
  const daysLeft = 7 - dayOfWk;

  return {
    def,
    monday,
    daysLeft,
    leader: topInSpan(def, players, rounds, practice, monday, nextMonday),
    lastWeekDef,
    lastWeekWinner: topInSpan(lastWeekDef, players, rounds, practice, prevMonday, monday),
  };
}

export interface WeeklyMatchup {
  a: string;
  b: string;
  aVal: { v: number; formatted: string; n: string } | null;
  bVal: { v: number; formatted: string; n: string } | null;
  leader: string | null;
}

/**
 * Deterministic Monday-seeded 1v1 pairings on this week's Crown metric. Every player sees the
 * exact same head-to-head pairings all week.
 */
export function weeklyMatchups(
  players: string[],
  rounds: TeamRound[],
  practice: TeamPracticeRow[],
  now = Date.now(),
): { def: BoardDef; pairs: WeeklyMatchup[] } {
  const { def, monday } = weeklyCrown(players, rounds, practice, now);
  const nextMonday = addDaysIso(monday, 7);
  if (players.length < 2) return { def, pairs: [] };

  const ordered = [...players].sort(
    (x, y) => hashSeed(`${monday}:${x}`) - hashSeed(`${monday}:${y}`) || x.localeCompare(y),
  );
  const inR = rounds.filter((r) => r.played_on && r.played_on >= monday && r.played_on < nextMonday);
  const inP = practice.filter((p) => p.played_on >= monday && p.played_on < nextMonday);
  const valOf = (u: string) => {
    const sc = sprintScore(
      def.key,
      inR.filter((r) => r.user_id === u),
      inP.filter((p) => p.user_id === u),
    );
    return sc ? { v: sc.v, formatted: def.fmt(sc.v), n: sc.n } : null;
  };

  const pairs: WeeklyMatchup[] = [];
  for (let i = 0; i + 1 < ordered.length; i += 2) {
    const a = ordered[i];
    const b = ordered[i + 1];
    const aVal = valOf(a);
    const bVal = valOf(b);
    let leader: string | null = null;
    if (aVal && bVal && aVal.v !== bVal.v) {
      leader = (def.lowBetter ? aVal.v < bVal.v : aVal.v > bVal.v) ? a : b;
    } else if (aVal && !bVal) {
      leader = a;
    } else if (bVal && !aVal) {
      leader = b;
    }
    pairs.push({ a, b, aVal, bVal, leader });
  }
  return { def, pairs };
}
