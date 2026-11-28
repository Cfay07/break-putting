import { roundStats } from './stats';
import type { Goal, Round } from './types';

export interface GoalRead {
  title: string;
  /** The number now, already formatted. Null when there is nothing to judge it on yet. */
  value: string | null;
  /** "of 50%" beside a make goal; nothing for the others. */
  of?: string;
  met: boolean;
  /** How full the bar is, 0 to 1. A met goal is full. */
  fill: number;
  sub: string;
}

const DAY = 86_400_000;
const signed1 = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(1)}`;

export function goalTitle(g: Goal): string {
  if (g.kind === 'make')
    return `Hole ${g.target === 0.5 ? 'half' : `${Math.round(g.target * 100)}%`} from ${g.from} to ${g.to} ft`;
  if (g.kind === 'threes') return `Under ${g.max} three-putt${g.max === 1 ? '' : 's'} a round`;
  return 'Gain strokes on tour putting';
}

/** Every goal is read from the rounds it is handed, so it follows the Stats filter like every other number. */
export function readGoal(g: Goal, rounds: Round[], baseline: [number, number][], now = Date.now()): GoalRead {
  const title = goalTitle(g);

  if (g.kind === 'make') {
    const putts = rounds.flatMap((r) => r.holes.flatMap((h) => h.putts)).filter((p) => p.d >= g.from && p.d <= g.to);
    if (!putts.length) return { title, value: null, met: false, fill: 0, sub: `No putts from ${g.from} to ${g.to} ft yet.` };
    const made = putts.filter((p) => p.made).length;
    const rate = made / putts.length;
    const short = Math.ceil(g.target * putts.length - made);
    return {
      title,
      value: `${Math.round(rate * 100)}%`,
      of: `of ${Math.round(g.target * 100)}%`,
      met: rate >= g.target,
      fill: Math.min(1, rate / g.target),
      sub:
        rate >= g.target
          ? `${made} of ${putts.length}.`
          : `${made} of ${putts.length}. ${short} more ${short === 1 ? 'make' : 'makes'} on the same putts would have done it.`,
    };
  }

  if (g.kind === 'threes') {
    let holes = 0;
    let threes = 0;
    for (const r of rounds) {
      const s = roundStats(r, baseline);
      holes += s.holesPlayed;
      threes += s.threePlus;
    }
    if (!holes) return { title, value: null, met: false, fill: 0, sub: 'No rounds yet.' };
    const per18 = (threes / holes) * 18;
    return {
      title,
      value: per18.toFixed(1),
      met: per18 < g.max,
      fill: per18 < g.max ? 1 : Math.min(1, g.max / per18),
      sub: `Per 18, ${rounds.length} ${rounds.length === 1 ? 'round' : 'rounds'}.`,
    };
  }

  const from = new Date(now - 30 * DAY).toISOString().slice(0, 10);
  const recent = rounds.filter((r) => r.date >= from);
  const per18 = (rs: Round[]) => {
    let holes = 0;
    let sg = 0;
    for (const r of rs) {
      const s = roundStats(r, baseline);
      holes += s.holesPlayed;
      sg += s.sg;
    }
    return holes ? (sg / holes) * 18 : null;
  };
  const now30 = per18(recent);
  if (now30 === null) return { title, value: null, met: false, fill: 0, sub: 'No rounds in the last 30 days.' };
  const all = per18(rounds) ?? now30;
  // Short of zero, the bar shows how much of the gap from your usual you have closed.
  const fill = now30 >= 0 ? 1 : all < 0 && now30 > all ? (now30 - all) / -all : 0;
  return {
    title,
    value: signed1(now30),
    met: now30 >= 0,
    fill,
    sub: `Per 18, last 30 days, ${recent.length} ${recent.length === 1 ? 'round' : 'rounds'}.`,
  };
}
