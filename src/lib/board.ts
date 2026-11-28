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
