import { expectedPutts } from './sg';
import { roundScale } from './stats';
import type { PracticeSet, Round } from './types';

/** Monday (YYYY-MM-DD) of the week containing an ISO date. */
export function weekMonday(isoDate: string): string {
  const d = new Date(`${isoDate.slice(0, 10)}T12:00:00Z`);
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0 .. Sunday = 6
  d.setUTCDate(d.getUTCDate() - day);
  return d.toISOString().slice(0, 10);
}

function prevWeekMonday(mondayIso: string): string {
  const d = new Date(`${mondayIso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 7);
  return d.toISOString().slice(0, 10);
}

export interface WeeklyActivity {
  current: number;
  best: number;
  activeThisWeek: boolean;
}

/**
 * Year-round activity streak: a Monday–Sunday week stays alive when you log at least one round OR
 * roll 18+ practice putts (e.g. the weekly test or a 10-minute session). Keeps habits alive through
 * rainouts and winter offseason.
 */
export function weeklyActivityStreak(
  rounds: Round[],
  practice: PracticeSet[],
  todayIso: string,
): WeeklyActivity {
  const activeWeeks = new Set<string>();
  for (const r of rounds) {
    if (r.finished && !r.practice && !(r as { deleted?: boolean }).deleted && r.date) {
      activeWeeks.add(weekMonday(r.date));
    }
  }
  const puttsByWeek = new Map<string, number>();
  const minsByWeek = new Map<string, number>();
  for (const s of practice) {
    if (!s.date) continue;
    const wk = weekMonday(s.date);
    puttsByWeek.set(wk, (puttsByWeek.get(wk) ?? 0) + (s.attempts || 0));
    if (s.startedAt && s.endedAt) {
      const m = Math.max(0, Math.min(30, (Date.parse(s.endedAt) - Date.parse(s.startedAt)) / 60_000));
      if (Number.isFinite(m)) minsByWeek.set(wk, (minsByWeek.get(wk) ?? 0) + m);
    }
    if (s.drill === 'weekly-test' && s.attempts > 0) activeWeeks.add(wk);
  }
  for (const [wk, pts] of puttsByWeek) {
    if (pts >= 18 || (minsByWeek.get(wk) ?? 0) >= 10) activeWeeks.add(wk);
  }

  const sorted = [...activeWeeks].sort();
  let best = 0;
  let run = 0;
  let prev = '';
  for (const wk of sorted) {
    if (prev && prevWeekMonday(wk) === prev) run++;
    else run = 1;
    if (run > best) best = run;
    prev = wk;
  }

  const thisWk = weekMonday(todayIso);
  const activeThisWeek = activeWeeks.has(thisWk);
  let cursor = activeThisWeek ? thisWk : prevWeekMonday(thisWk);
  let current = 0;
  while (activeWeeks.has(cursor)) {
    current++;
    cursor = prevWeekMonday(cursor);
  }
  return { current, best, activeThisWeek };
}

export interface PracticeProof {
  bandLabel: string;
  isLag: boolean;
  sets: number;
  putts: number;
  minutes: number;
  roundsBefore: number;
  roundsAfter: number;
  beforePct: number;
  afterPct: number;
  sgDeltaPer18: number;
  confidence: 'Early signal' | 'Trending' | 'Confirmed';
}

const PROOF_BANDS = [
  { key: 'b35', label: '3 to 5 ft', lo: 3, hi: 5, isLag: false },
  { key: 'b610', label: '6 to 10 ft', lo: 6, hi: 10, isLag: false },
  { key: 'b1120', label: '11 to 20 ft', lo: 11, hi: 20, isLag: false },
  { key: 'lag', label: '21 ft+ lag', lo: 21, hi: 120, isLag: true },
] as const;

export function signalConfidence(n: number, solidAt = 25, trendingAt = 12): 'Early signal' | 'Trending' | 'Confirmed' {
  if (n >= solidAt) return 'Confirmed';
  if (n >= trendingAt) return 'Trending';
  return 'Early signal';
}

/**
 * Connects Practice to on-course results: when a player rolls 3+ sets (24+ putts) in a distance
 * band and has 2+ rounds before and 2+ rounds after that practice started, reports the before/after
 * on-course make % (or 2-putt % for lag) and strokes-gained delta per 18 holes.
 */
export function practiceToCourseProof(
  sets: PracticeSet[],
  rounds: Round[],
  baseline: [number, number][],
): PracticeProof | null {
  const realRounds = rounds
    .filter((r) => r.finished && !r.practice && !(r as { deleted?: boolean }).deleted && r.date)
    .sort((a, b) => a.date.localeCompare(b.date));
  if (realRounds.length < 4 || sets.length < 3) return null;

  let bestProof: (PracticeProof & { score: number }) | null = null;

  for (const band of PROOF_BANDS) {
    const matchingSets = sets
      .filter((s) => {
        if (!s.stations?.length) return false;
        return s.stations.some((st) => st.d >= band.lo && st.d <= band.hi && st.attempts > 0);
      })
      .sort((a, b) => a.date.localeCompare(b.date));

    if (matchingSets.length < 3) continue;
    const bandPutts = matchingSets.reduce(
      (sum, s) =>
        sum +
        (s.stations ?? []).filter((st) => st.d >= band.lo && st.d <= band.hi).reduce((n, st) => n + st.attempts, 0),
      0,
    );
    if (bandPutts < 24) continue;

    // Pick a split date among matchingSets that leaves >=2 rounds before and >=2 rounds on/after
    let chosenStart: string | null = null;
    for (const s of matchingSets) {
      const bef = realRounds.filter((r) => r.date < s.date).length;
      const aft = realRounds.filter((r) => r.date >= s.date).length;
      if (bef >= 2 && aft >= 2) {
        chosenStart = s.date;
        break;
      }
    }
    if (!chosenStart) continue;

    const activeSets = matchingSets.filter((s) => s.date >= chosenStart!);
    if (activeSets.length < 2) continue;

    const beforeRounds = realRounds.filter((r) => r.date < chosenStart!).slice(-6);
    const afterRounds = realRounds.filter((r) => r.date >= chosenStart!);

    const measure = (rs: Round[]) => {
      let tries = 0;
      let good = 0;
      let sgTotal = 0;
      for (const r of rs) {
        const scale = roundScale(r);
        let roundBandSg = 0;
        for (const h of r.holes) {
          if (!h.putts.length) continue;
          if (band.isLag) {
            const fp = h.putts[0];
            if (fp.d >= band.lo && fp.d <= band.hi) {
              tries++;
              if (h.putts.length <= 2) good++;
              roundBandSg += expectedPutts(baseline, fp.d) - h.putts.length;
            }
          } else {
            h.putts.forEach((p, idx) => {
              if (p.d >= band.lo && p.d <= band.hi) {
                tries++;
                if (p.made) good++;
                const next = h.putts[idx + 1];
                const after = p.made || !next ? 0 : expectedPutts(baseline, next.d);
                roundBandSg += expectedPutts(baseline, p.d) - 1 - after;
              }
            });
          }
        }
        sgTotal += roundBandSg * scale;
      }
      return {
        tries,
        pct: tries > 0 ? Math.round((good / tries) * 100) : null,
        sgPer18: rs.length > 0 ? sgTotal / rs.length : 0,
      };
    };

    const bef = measure(beforeRounds);
    const aft = measure(afterRounds);
    if (bef.tries < 5 || aft.tries < 5 || bef.pct === null || aft.pct === null) continue;

    const minutes = Math.round(
      activeSets.reduce((sum, s) => {
        if (!s.startedAt || !s.endedAt) return sum;
        const m = (Date.parse(s.endedAt) - Date.parse(s.startedAt)) / 60_000;
        return Number.isFinite(m) && m > 0 ? sum + Math.min(30, m) : sum;
      }, 0),
    );
    const putts = activeSets.reduce(
      (sum, s) =>
        sum +
        (s.stations ?? []).filter((st) => st.d >= band.lo && st.d <= band.hi).reduce((n, st) => n + st.attempts, 0),
      0,
    );
    const sgDeltaPer18 = aft.sgPer18 - bef.sgPer18;
    const minSample = Math.min(bef.tries, aft.tries);
    const score = activeSets.length * 10 + Math.abs(sgDeltaPer18) * 12 + minSample;
    if (!bestProof || score > bestProof.score) {
      bestProof = {
        score,
        bandLabel: band.label,
        isLag: band.isLag,
        sets: activeSets.length,
        putts,
        minutes,
        roundsBefore: beforeRounds.length,
        roundsAfter: afterRounds.length,
        beforePct: bef.pct,
        afterPct: aft.pct,
        sgDeltaPer18,
        confidence: signalConfidence(minSample),
      };
    }
  }

  if (!bestProof) return null;
  const { score: _s, ...clean } = bestProof;
  return clean;
}
