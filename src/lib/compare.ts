import { bleedSummary } from './bleed';
import { formOf } from './form';
import { fmtDate, signed } from './format';
import { shortCourse } from './roundSummary';
import { holeSG } from './sg';
import { courseKey, holesPlayed, lagSaves, overall, roundScale, roundStats, type BucketKey } from './stats';
import type { Putter, Round } from './types';

export type CompareTarget =
  | { kind: 'round'; id: string }
  | { kind: 'avg' }
  | { kind: 'last5' }
  | { kind: 'best' }
  | { kind: 'course'; key: string; label: string }
  | { kind: 'putter'; id: string; label: string };

export const BANDS: { key: string; label: string; buckets: BucketKey[] }[] = [
  { key: 'tapin', label: 'Tap-ins ≤2 ft', buckets: ['tapin'] },
  { key: 'b35', label: '3 to 5 ft', buckets: ['b35'] },
  { key: 'b68', label: '6 to 8 ft', buckets: ['b68'] },
  { key: 'b915', label: '9 to 15 ft', buckets: ['b915'] },
  { key: 'lag', label: 'Lag 16 ft+', buckets: ['b1630', 'b3140', 'b4150', 'b5160', 'b61'] },
];

export interface CompareSide {
  target: CompareTarget;
  title: string;
  short: string;
  sub: string;
  rounds: number;
  single: Round | null;
  scaled: boolean;
  score: number | null;
  sg: number | null;
  putts: number | null;
  onePutts: number | null;
  threePutts: number | null;
  make35: number | null;
  make610: number | null;
  lagPct: number | null;
  bled: number | null;
  form: number | null;
  gir: number | null;
  bands: Record<string, number>;
}

export interface HoleDiff {
  hole: number;
  par?: number;
  aScore?: number;
  bScore?: number;
  aPutts: number;
  bPutts: number;
  aSg: number | null;
  bSg: number | null;
  diff: number | null;
}

export function bestPuttingRound(rounds: Round[], baseline: [number, number][]): Round | null {
  if (!rounds.length) return null;
  let best = rounds[0];
  let bestSg = roundStats(best, baseline).sg * roundScale(best);
  for (let i = 1; i < rounds.length; i++) {
    const r = rounds[i];
    const sg = roundStats(r, baseline).sg * roundScale(r);
    if (sg > bestSg) {
      best = r;
      bestSg = sg;
    }
  }
  return best;
}

function makePct(rounds: Round[], lo: number, hi: number): number | null {
  const ps = rounds.flatMap((r) => r.holes.flatMap((h) => h.putts)).filter((p) => p.d >= lo && p.d <= hi);
  if (!ps.length) return null;
  return (ps.filter((p) => p.made).length / ps.length) * 100;
}

function onePuttsPer18(rounds: Round[]): number | null {
  if (!rounds.length) return null;
  const total = rounds.reduce((sum, r) => {
    const ones = r.holes.filter((h) => h.putts.length === 1 && h.putts[0].made).length;
    return sum + ones * roundScale(r);
  }, 0);
  return total / rounds.length;
}

function avgScorePer18(rounds: Round[]): number | null {
  const scored = rounds.filter((r) => r.score !== undefined);
  if (!scored.length) return null;
  return scored.reduce((sum, r) => sum + r.score! * roundScale(r), 0) / scored.length;
}

function avgForm(rounds: Round[], baseline: [number, number][]): number | null {
  const fs = rounds.map((r) => formOf(r, baseline)).filter((f) => f !== null);
  if (!fs.length) return null;
  return fs.reduce((sum, f) => sum + f.score, 0) / fs.length;
}

function resolveGroup(
  target: CompareTarget,
  rounds: Round[],
  baseline: [number, number][],
  putters: Putter[],
): { group: Round[]; title: string; short: string; sub: string; single: Round | null } {
  const putterName = (id?: string) => putters.find((p) => p.id === id)?.name;

  if (target.kind === 'round') {
    const r = rounds.find((x) => x.id === target.id) ?? rounds[0];
    const holes = holesPlayed(r) || r.holes.length;
    const pName = putterName(r.putterId);
    const parts = [fmtDate(r.date), holes < 18 ? `${holes} holes` : '', pName ?? ''].filter(Boolean);
    return {
      group: r ? [r] : [],
      title: shortCourse(r.course) || 'Course not named',
      short: fmtDate(r.date),
      sub: parts.join(' · '),
      single: r ?? null,
    };
  }
  if (target.kind === 'last5') {
    const group = rounds.slice(0, Math.min(5, rounds.length));
    return { group, title: `Last ${group.length} rounds`, short: `Last ${group.length}`, sub: 'Recent average', single: null };
  }
  if (target.kind === 'best') {
    const r = bestPuttingRound(rounds, baseline) ?? rounds[0];
    return {
      group: r ? [r] : [],
      title: `Best · ${shortCourse(r.course) || 'Course'}`,
      short: 'Best',
      sub: `${fmtDate(r.date)} · ${putterName(r.putterId) ?? `${holesPlayed(r)} holes`}`,
      single: r ?? null,
    };
  }
  if (target.kind === 'course') {
    const group = rounds.filter((r) => courseKey(r.course ?? '') === target.key);
    return {
      group,
      title: target.label,
      short: 'Course avg',
      sub: `Average of ${group.length} ${group.length === 1 ? 'round' : 'rounds'}`,
      single: null,
    };
  }
  if (target.kind === 'putter') {
    const group = rounds.filter((r) => r.putterId === target.id);
    return {
      group,
      title: target.label,
      short: target.label.split(' ')[0],
      sub: `Average of ${group.length} ${group.length === 1 ? 'round' : 'rounds'}`,
      single: null,
    };
  }
  return {
    group: rounds,
    title: 'My average',
    short: `Avg (${rounds.length})`,
    sub: `All ${rounds.length} rounds`,
    single: null,
  };
}

export function buildCompareSide(
  target: CompareTarget,
  rounds: Round[],
  baseline: [number, number][],
  putters: Putter[],
): CompareSide {
  const { group, title, short, sub, single } = resolveGroup(target, rounds, baseline, putters);
  const o = overall(group, baseline);
  const bleed = bleedSummary(group);
  const lag = lagSaves(group);
  const bands: Record<string, number> = {};
  for (const b of BANDS) {
    bands[b.key] = b.buckets.reduce((sum, bk) => sum + (o.bucketSgPerRound[bk] ?? 0), 0);
  }
  return {
    target,
    title,
    short,
    sub,
    rounds: group.length,
    single,
    scaled: group.some((r) => roundScale(r) > 1),
    score: avgScorePer18(group),
    sg: o.sgPerRound,
    putts: o.puttsPerRound,
    onePutts: onePuttsPer18(group),
    threePutts: o.threePuttsPerRound,
    make35: makePct(group, 3, 5),
    make610: makePct(group, 6, 10),
    lagPct: lag.lags > 0 ? (lag.good / lag.lags) * 100 : null,
    bled: bleed.shotsPerRound,
    form: avgForm(group, baseline),
    gir: o.girPerRound,
    bands,
  };
}

export function compareVerdict(a: CompareSide, b: CompareSide): string | null {
  if (a.sg === null || b.sg === null) return null;
  const diff = a.sg - b.sg;
  const drivers = BANDS.map((band) => ({
    label: band.label.replace(' ≤2 ft', '').replace(' 16 ft+', ''),
    delta: a.bands[band.key] - b.bands[band.key],
  }))
    .filter((d) => (diff >= 0 ? d.delta > 0.25 : d.delta < -0.25))
    .sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta))
    .slice(0, 2);

  if (Math.abs(diff) < 0.2) {
    return `${a.short} and ${b.short} were practically even on the greens (${signed(diff, 2)} strokes).`;
  }
  const verb = diff > 0 ? `beat ${b.short} by ${diff.toFixed(1)} strokes` : `lost ${Math.abs(diff).toFixed(1)} strokes to ${b.short}`;
  if (!drivers.length) return `${a.short} ${verb} on the greens.`;
  const parts = drivers.map((d) => `${d.label.toLowerCase()} (${signed(d.delta, 1)})`);
  const tail = parts.length === 2 ? `${parts[0]} and ${parts[1]}` : parts[0];
  return `${a.short} ${verb}. Biggest difference: ${tail}.`;
}

export function holeByHoleDiff(a: Round | null, b: Round | null, baseline: [number, number][]): HoleDiff[] {
  if (!a || !b || a.id === b.id) return [];
  if (!a.course || !b.course || courseKey(a.course) !== courseKey(b.course)) return [];
  const bMap = new Map(b.holes.map((h) => [h.hole, h]));
  const out: HoleDiff[] = [];
  for (const ah of a.holes) {
    const bh = bMap.get(ah.hole);
    if (!bh || (!ah.putts.length && !bh.putts.length)) continue;
    const aSg = ah.putts.length ? holeSG(baseline, ah.putts.map((p) => p.d), ah.putts.length) : null;
    const bSg = bh.putts.length ? holeSG(baseline, bh.putts.map((p) => p.d), bh.putts.length) : null;
    out.push({
      hole: ah.hole,
      par: ah.par ?? bh.par,
      aScore: ah.strokes,
      bScore: bh.strokes,
      aPutts: ah.putts.length,
      bPutts: bh.putts.length,
      aSg,
      bSg,
      diff: aSg !== null && bSg !== null ? aSg - bSg : null,
    });
  }
  return out;
}

export function targetKey(t: CompareTarget): string {
  if (t.kind === 'round') return `round:${t.id}`;
  if (t.kind === 'course') return `course:${t.key}`;
  if (t.kind === 'putter') return `putter:${t.id}`;
  return t.kind;
}
