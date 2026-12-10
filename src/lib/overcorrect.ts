import { compareRates, type Verdict } from './topicFindings';
import { byPlayed, type Round } from './types';

/** Back-to-back misses each side needs before a row says anything. */
export const MIN_OVERCORRECT = 20;

export interface OvercorrectRow {
  /** Next-green misses after the trigger (ran long, or missed low), and how many went the other way. */
  after: { hits: number; n: number };
  /** The same next-green miss after every other kind of miss. */
  other: { hits: number; n: number };
  ready: boolean;
  /** Clear or lean only when the gap is real; `more` says which way. */
  verdict: Verdict;
  more: boolean;
}

export interface Overcorrect {
  /** Short after a long miss. */
  speed: OvercorrectRow;
  /** High after a low miss. */
  brk: OvercorrectRow;
}

function row(after: { hits: number; n: number }, other: { hits: number; n: number }): OvercorrectRow {
  const ready = after.n >= MIN_OVERCORRECT && other.n >= MIN_OVERCORRECT;
  const cmp = ready
    ? compareRates({ made: after.hits, tried: after.n }, { made: other.hits, tried: other.n })
    : { verdict: 'none' as const, better: false };
  return { after, other, ready, verdict: cmp.verdict, more: cmp.better };
}

/**
 * Whether a miss one way sends the next green's miss the other way: blow one past on 6, baby the
 * next one short on 7. First putts on back-to-back holes, both missed, both tagged. Whether the
 * comebacker dropped does not matter, so this catches the habit before it turns into a Bleed.
 */
export function overcorrectOf(rounds: Round[]): Overcorrect {
  const speed = { after: { hits: 0, n: 0 }, other: { hits: 0, n: 0 } };
  const brk = { after: { hits: 0, n: 0 }, other: { hits: 0, n: 0 } };

  for (const r of rounds.filter((x) => x.finished && !x.practice).sort(byPlayed)) {
    const holes = [...r.holes].sort((a, b) => a.hole - b.hole);
    for (let i = 1; i < holes.length; i++) {
      if (holes[i].hole !== holes[i - 1].hole + 1) continue;
      const prev = holes[i - 1].putts[0];
      const next = holes[i].putts[0];
      if (!prev || !next || prev.made || next.made) continue;

      if (prev.speed && next.speed) {
        const side = prev.speed === 'long' ? speed.after : speed.other;
        side.n++;
        if (next.speed === 'short') side.hits++;
      }
      if (prev.missSide && next.missSide) {
        const side = prev.missSide === 'low' ? brk.after : brk.other;
        side.n++;
        if (next.missSide === 'high') side.hits++;
      }
    }
  }
  return { speed: row(speed.after, speed.other), brk: row(brk.after, brk.other) };
}

const pct = (t: { hits: number; n: number }) => Math.round((t.hits / t.n) * 100);

/** One sentence per row that is ready. Never calls a habit off a gap the test can't stand behind. */
export function overcorrectStory(o: Overcorrect): string | null {
  const parts: string[] = [];
  const { speed, brk } = o;
  if (speed.ready) {
    const nums = `(${pct(speed.after)}% against ${pct(speed.other)}%)`;
    if (speed.verdict === 'clear' && speed.more)
      parts.push(`You overcorrect your speed: after running one past, your next miss comes up short more often ${nums}.`);
    else if (speed.verdict === 'clear')
      parts.push(`You don't overcorrect your speed. After running one past, your next miss comes up short less often than after your other misses ${nums}.`);
    else if (speed.verdict === 'lean' && speed.more)
      parts.push(`Short after a long miss leans above your other misses ${nums}, not enough to call yet.`);
    else parts.push(`No sign of overcorrecting your speed ${nums}.`);
  }
  if (brk.ready) {
    const gap = pct(brk.after) - pct(brk.other);
    if (brk.verdict === 'clear' && brk.more)
      parts.push(`You over-read after a low miss: your next miss is high ${pct(brk.after)}% of the time, against ${pct(brk.other)}% after your other misses.`);
    else if (gap > 0) parts.push(`High after a low miss is only ${gap} points over your other misses, not enough to call yet.`);
    else parts.push('No sign of over-reading after a low miss.');
  }
  return parts.length ? parts.join(' ') : null;
}
