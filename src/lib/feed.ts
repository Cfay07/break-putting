import { timePracticed } from './board';
import type { PlayerStats, TeamRound } from './teams';

/** A practice set as a teammate sees it. */
export interface TeamPracticeRow {
  user_id: string;
  set_id: string;
  played_on: string;
  title: string;
  kind: 'test' | 'set';
  made: number;
  attempts: number;
  /** The session it was rolled in, so the coach can see who did the week's practice. */
  session?: string | null;
  /** When the set started and was saved. Null on sets from before times were kept. */
  started_at?: string | null;
  ended_at?: string | null;
}

export interface Reaction {
  post: string;
  user_id: string;
}

export type ReactionKind = 'pure' | 'clutch' | 'brutal' | 'cooked';

export const QUICK_REACTIONS: { kind: ReactionKind; label: string }[] = [
  { kind: 'pure', label: 'Pure' },
  { kind: 'clutch', label: 'Clutch' },
  { kind: 'brutal', label: 'Brutal' },
  { kind: 'cooked', label: 'Cooked' },
];

export const reactionPostKey = (basePost: string, kind: ReactionKind) => `${basePost}:${kind}`;

export function parseReactionKind(basePost: string, storedPost: string): ReactionKind | null {
  if (storedPost === basePost) return 'pure';
  if (!storedPost.startsWith(`${basePost}:`)) return null;
  const suffix = storedPost.slice(basePost.length + 1) as ReactionKind;
  return QUICK_REACTIONS.some((r) => r.kind === suffix) ? suffix : null;
}

export function reactionsBreakdown(basePost: string, reactions: Reaction[], me: string) {
  return QUICK_REACTIONS.map(({ kind, label }) => {
    const matching = reactions.filter((r) => parseReactionKind(basePost, r.post) === kind);
    const users = [...new Set(matching.map((r) => r.user_id))];
    return {
      kind,
      label,
      count: users.length,
      mine: users.includes(me),
      users,
    };
  });
}

export type Post =
  | {
      kind: 'round';
      key: string;
      user: string;
      date: string;
      headline: string;
      big: { putts: number | null; three: number | null; sg: number | null };
      highlight: string | null;
      /** Tough-day banter line (3+ three-putts or multi-hole bleed after a mistake). */
      lowlight?: string | null;
      /** Rare enough to stand out: a long one holed, or a pile of one-putts. */
      hot: boolean;
      /** The longest first putt holed, so the feed can mark the team's longest. */
      longest: number | null;
      roundId: string;
    }
  | {
      kind: 'practice';
      key: string;
      user: string;
      date: string;
      headline: string;
      test: { made: number; attempts: number } | null;
      /** Made against the same player's test before this one. */
      testChange: number | null;
      sets: { title: string; made: number; attempts: number }[];
      /** Timed sets only. Zero when none of the day's sets kept times. */
      minutes: number;
      /** True when this practice day completed the coach's active weekly assignment. */
      didAssignment?: boolean;
    };

export interface Live {
  user: string;
  hole: number;
  thru: number;
  course?: string;
  putts?: number;
  toPar?: number | null;
  proj?: { putts: number; toPar: number | null; score: number | null } | null;
}

/**
 * Live means the round was updated in the last three hours. Counting from the last update, not the
 * start, keeps a five-hour round live to the 18th, and a round abandoned on the 9th green drops off
 * three hours later instead of showing the player on the 9th for days.
 */
export const LIVE_HOURS = 3;

export function isLive(live: { started_at: string } | null | undefined, updatedAt?: string, now = Date.now()): boolean {
  if (!live) return false;
  const last = Math.max(Date.parse(live.started_at), updatedAt ? Date.parse(updatedAt) : 0);
  return now - last < LIVE_HOURS * 3600_000;
}

export function liveNow(stats: PlayerStats[], members: string[], now = Date.now()): Live[] {
  return stats
    .filter((s) => members.includes(s.user_id) && isLive(s.live, s.updated_at, now))
    .map((s) => ({
      user: s.user_id,
      hole: s.live!.hole,
      thru: s.live!.thru,
      course: s.live!.course,
      putts: s.live!.putts,
      toPar: s.live!.to_par,
      proj: s.live!.proj,
    }));
}

/** The one line worth saying about a round, from the hole detail a teammate can see. */
export function highlightOf(r: TeamRound, streakHoles = 0): string | null {
  const holed = (r.detail ?? []).filter((h) => h.p === 1 && h.d !== null && h.d >= 15).sort((a, b) => b.d! - a.d!)[0];
  if (holed) return `Holed a ${holed.d}-footer on ${holed.h}.`;
  if (r.three_putts === 0 && (r.holes_played ?? 0) >= 9) {
    return streakHoles >= 27 ? `${streakHoles} straight holes without a three-putt.` : 'No three-putts.';
  }
  const ones = (r.detail ?? []).filter((h) => h.p === 1).length;
  if (ones >= 6) return `${ones} one-putts.`;
  return null;
}

export function lowlightOf(r: TeamRound): string | null {
  const holes = (r.detail ?? []).filter((h) => h.p > 0).sort((a, b) => a.h - b.h);
  let bled = 0;
  let bleeding = false;
  for (const h of holes) {
    const mistake = h.p >= 3 || (h.p === 2 && h.d !== null && h.d <= 6);
    if (mistake) {
      bleeding = true;
      continue;
    }
    if (bleeding) {
      if (h.v !== null && h.v > 0) bled += h.v;
      else if (h.v !== null && h.v <= 0) bleeding = false;
    }
  }
  if (bled >= 3) return `Bleed alert · dropped ${bled} shots after putting mistakes.`;
  if ((r.three_putts ?? 0) >= 3) {
    const where = holes.filter((h) => h.p >= 3).map((h) => h.h);
    return where.length >= 2
      ? `${r.three_putts} three-putts (holes ${where.join(', ')}).`
      : `${r.three_putts} three-putts.`;
  }
  return null;
}

function noThreeStreakByRound(rounds: TeamRound[]): Map<string, number> {
  const out = new Map<string, number>();
  const byUser = new Map<string, TeamRound[]>();
  for (const r of rounds) {
    if (!r.played_on) continue;
    byUser.set(r.user_id, [...(byUser.get(r.user_id) ?? []), r]);
  }
  for (const [, rs] of byUser) {
    const asc = rs.slice().sort((a, b) => a.played_on!.localeCompare(b.played_on!) || a.round_id.localeCompare(b.round_id));
    let running = 0;
    for (const r of asc) {
      const holes = (r.detail ?? []).filter((h) => h.p > 0).sort((a, b) => a.h - b.h);
      if (holes.length > 0) {
        for (const h of holes) {
          if (h.p >= 3) running = 0;
          else running++;
        }
      } else if (r.three_putts === 0 && (r.holes_played ?? 0) > 0) {
        running += r.holes_played!;
      } else if ((r.three_putts ?? 0) > 0) {
        running = 0;
      }
      out.set(`${r.user_id}:${r.round_id}`, running);
    }
  }
  return out;
}

function isHot(r: TeamRound): boolean {
  const ones = (r.detail ?? []).filter((h) => h.p === 1);
  return ones.some((h) => (h.d ?? 0) >= 25) || ones.length >= 8;
}

/**
 * Every post is made from what was logged: nobody writes one. A round is one post. A day of
 * practice is one post per player, so twelve drills do not bury everything else.
 */
export function buildFeed(
  rounds: TeamRound[],
  practice: TeamPracticeRow[],
  names: Map<string, string>,
  focus?: { session: string; set_at: string } | null,
): Post[] {
  const name = (u: string) => names.get(u) ?? 'A teammate';
  const streaks = noThreeStreakByRound(rounds);
  const focusFrom = focus?.set_at.slice(0, 10) ?? '';
  const posts: Post[] = rounds
    .filter((r) => r.played_on)
    .map((r) => {
      const streak = streaks.get(`${r.user_id}:${r.round_id}`) ?? 0;
      const hi = highlightOf(r, streak);
      return {
        kind: 'round' as const,
        key: `round:${r.user_id}:${r.round_id}`,
        user: r.user_id,
        date: r.played_on!,
        headline:
          r.score !== null && (r.holes_played ?? 0) >= 9
            ? `${name(r.user_id)} shot ${r.score}${r.course ? ` at ${r.course}` : ''}`
            : `${name(r.user_id)} logged ${r.holes_played ?? ''} holes${r.course ? ` at ${r.course}` : ''}`.replace(
                '  ',
                ' ',
              ),
        big: { putts: r.putts, three: r.three_putts, sg: r.sg },
        highlight: hi,
        lowlight: hi ? null : lowlightOf(r),
        hot: isHot(r),
        longest:
          (r.detail ?? [])
            .filter((h) => h.p === 1 && h.d !== null)
            .reduce<number | null>((a, h) => (a === null || h.d! > a ? h.d! : a), null),
        roundId: r.round_id,
      };
    });

  const days = new Map<string, TeamPracticeRow[]>();
  for (const p of practice) {
    const k = `${p.user_id}|${p.played_on}`;
    days.set(k, [...(days.get(k) ?? []), p]);
  }
  for (const [k, sets] of days) {
    const [user, date] = k.split('|');
    const test = sets.find((s) => s.kind === 'test');
    const drills = sets.filter((s) => s.kind === 'set');
    const before = practice
      .filter((p) => p.user_id === user && p.kind === 'test' && p.played_on < date && p.attempts > 0)
      .sort((a, b) => b.played_on.localeCompare(a.played_on))[0];
    const { minutes } = timePracticed(sets);
    const didAssignment = !!focus && date >= focusFrom && sets.some((s) => s.session === focus.session);
    posts.push({
      kind: 'practice',
      key: `practice:${user}:${date}`,
      user,
      date,
      headline: didAssignment
        ? `${name(user)} finished this week's assignment`
        : minutes
          ? `${name(user)} practiced ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`
          : test
            ? `${name(user)} took the weekly test`
            : `${name(user)} practiced ${drills.length} ${drills.length === 1 ? 'drill' : 'drills'}`,
      test: test ? { made: test.made, attempts: test.attempts } : null,
      testChange: test && before ? test.made - before.made : null,
      sets: drills.map((s) => ({ title: s.title, made: s.made, attempts: s.attempts })),
      minutes,
      didAssignment,
    });
  }
  return posts.sort((a, b) => b.date.localeCompare(a.date) || (a.kind === 'round' ? -1 : 1));
}

export function reactionsFor(post: string, reactions: Reaction[], me: string) {
  const on = reactions.filter((r) => r.post === post);
  return { count: on.length, mine: on.some((r) => r.user_id === me) };
}
