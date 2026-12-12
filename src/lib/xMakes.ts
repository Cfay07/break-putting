import { expectedPutts } from './sg';
import type { Putt, Round } from './types';

export interface FirstMakesSummary {
  made: number;
  attempts: number;
  expected: number;
  delta: number;
}

/**
 * First-putt makes against expected makes (xMakes). Uses the player's break-aware make model when
 * available, falling back to 2 - expectedPutts(baseline, d) on each hole's opening putt.
 */
export function expectedFirstMakes(
  round: Round,
  baseline: [number, number][],
  chanceOf?: (p: Putt) => number | null,
): FirstMakesSummary | null {
  const firsts = round.holes.filter((h) => h.putts.length > 0).map((h) => h.putts[0]);
  if (firsts.length < 6) return null;
  let made = 0;
  let expected = 0;
  for (const p of firsts) {
    if (p.made) made++;
    const c = chanceOf?.(p) ?? Math.min(0.99, Math.max(0.01, 2 - expectedPutts(baseline, p.d)));
    expected += c;
  }
  return {
    made,
    attempts: firsts.length,
    expected,
    delta: made - expected,
  };
}

/**
 * 4-quadrant diagnosis pairing Form (execution quality) with actual makes vs xMakes (outcome).
 * Returns null when the outcome is close to expected so we don't invent drama on an average day.
 */
export function formVsMakesLine(formScore: number | null, summary: FirstMakesSummary | null): string | null {
  if (formScore === null || !summary || Math.abs(summary.delta) < 0.6) return null;
  if (formScore >= 6 && summary.delta <= -0.6) {
    return "Good strokes that didn't drop — don't touch your stroke.";
  }
  if (formScore < 5 && summary.delta >= 0.6) {
    return 'Putts fell on loose strokes — got away with one.';
  }
  if (formScore >= 6 && summary.delta >= 0.6) {
    return 'Clean strokes and putts dropped.';
  }
  if (formScore < 5 && summary.delta <= -0.6) {
    return 'Loose strokes cost makes today.';
  }
  return null;
}

export interface CommitSplit {
  yesMade: number;
  yesTotal: number;
  noMade: number;
  noTotal: number;
  yesPct: number;
  noPct: number;
}

/**
 * Returns a Committed vs. Not-Committed highlight only when there are enough putts on both sides
 * (>=3 committed, >=2 uncommitted, outside 2-ft tap-ins) and at least a 35-point make-rate gap.
 */
export function commitSplitHighlight(round: Round): CommitSplit | null {
  const tagged = round.holes
    .flatMap((h) => h.putts)
    .filter((p) => p.d > 2 && p.uncommitted !== undefined);
  const yes = tagged.filter((p) => !p.uncommitted);
  const no = tagged.filter((p) => p.uncommitted);
  if (yes.length < 3 || no.length < 2) return null;
  const yesMade = yes.filter((p) => p.made).length;
  const noMade = no.filter((p) => p.made).length;
  const yesRate = yesMade / yes.length;
  const noRate = noMade / no.length;
  if (yesRate - noRate < 0.35) return null;
  return {
    yesMade,
    yesTotal: yes.length,
    noMade,
    noTotal: no.length,
    yesPct: Math.round(yesRate * 100),
    noPct: Math.round(noRate * 100),
  };
}
