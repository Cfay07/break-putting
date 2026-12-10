import { strokeFaults, strokeJudged } from './form';
import { byPlayed, type Putt, type Round } from './types';

/** Checked putts required on a side before a Form split is shown as a finding. */
export const FORM_SPLIT_MIN = 20;

export interface FormFix {
  label: string;
  to: string;
}

const FAULT_GROUPS: { key: string; miss: string; names: string[]; fix: FormFix }[] = [
  { key: 'line', miss: 'Off line', names: ['pushed', 'pulled'], fix: { label: 'Gate drill for line', to: '/practice/drill/gate-6' } },
  { key: 'pace', miss: 'Pace', names: ['decel', 'accel'], fix: { label: 'Metronome for pace', to: '/practice/tempo' } },
  { key: 'strike', miss: 'Strike', names: ['toe', 'heel'], fix: { label: 'Practice strike', to: '/practice' } },
  { key: 'mind', miss: 'Not committed', names: ['not committed'], fix: { label: 'Practice', to: '/practice' } },
];

export interface FormLengthRow {
  key: 'short' | 'mid' | 'long';
  label: string;
  clean: number;
  judged: number;
  score: number;
  ready: boolean;
  /** What goes wrong at this length: the biggest fault group, and the next one when it is within one. */
  miss: { key: string; title: string; detail: string; fix: FormFix } | null;
}

function summarizeLength(key: FormLengthRow['key'], label: string, putts: Putt[]): FormLengthRow {
  const judged = putts.length;
  const faultLists = putts.map((p) => strokeFaults(p));
  const clean = faultLists.filter((fs) => fs.length === 0).length;

  const groups = FAULT_GROUPS.map((g) => ({
    g,
    count: faultLists.filter((fs) => fs.some((f) => g.names.includes(f))).length,
    parts: g.names
      .map((n) => ({ n, c: faultLists.filter((fs) => fs.includes(n)).length }))
      .filter((x) => x.c > 0)
      .sort((a, b) => b.c - a.c),
  }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count);

  let miss: FormLengthRow['miss'] = null;
  if (groups.length) {
    const [top, next] = groups;
    const both = next && next.count >= top.count - 1;
    miss = both
      ? {
          key: top.g.key,
          title: `${top.g.miss}, ${next.g.miss.toLowerCase()}`,
          detail: `${top.count} ${top.g.miss.toLowerCase()}, ${next.count} ${next.g.miss.toLowerCase()}`,
          fix: top.g.fix,
        }
      : {
          key: top.g.key,
          title: top.g.miss,
          detail: top.parts.map((x) => `${x.c} ${x.n}`).join(', '),
          fix: top.g.fix,
        };
  }

  return { key, label, clean, judged, score: judged ? (clean / judged) * 10 : 0, ready: judged >= FORM_SPLIT_MIN, miss };
}

/** Form broken down by putt length. Checked strokes start past tap-in range, so "inside 10" means 3 to 10 ft. */
export function formByLength(rounds: Round[]): FormLengthRow[] {
  const real = rounds.filter((r) => r.finished && !r.practice);
  const putts = real.flatMap((r) => r.holes.flatMap((h) => h.putts)).filter(strokeJudged);
  return [
    summarizeLength('short', 'Inside 10 ft', putts.filter((p) => p.d <= 10)),
    summarizeLength('mid', '11 to 20 ft', putts.filter((p) => p.d > 10 && p.d <= 20)),
    summarizeLength('long', 'Over 20 ft', putts.filter((p) => p.d > 20)),
  ];
}

const RANGE = { short: { lo: 0, hi: 10 }, mid: { lo: 10, hi: 20 }, long: { lo: 20, hi: Infinity } } as const;

/**
 * The by-length verdict: is the stroke as clean at every length, and how the miss changes. Rows
 * with the same miss next to each other read as one stretch: "off line inside 20 feet".
 */
export function formByLengthStory(rows: FormLengthRow[]): { text: string; fixes: FormFix[] } | null {
  const ready = rows.filter((r) => r.ready);
  if (ready.length < 2) return null;
  const scores = ready.map((r) => r.score);
  const spread = Math.max(...scores) - Math.min(...scores);
  const best = ready.reduce((a, b) => (b.score > a.score ? b : a));
  const worst = ready.reduce((a, b) => (b.score < a.score ? b : a));
  const head =
    spread < 1
      ? 'Your stroke is just as clean at every length.'
      : `Your stroke is cleanest ${best.label.toLowerCase()} and loosest ${worst.label.toLowerCase()}.`;

  const runs: { key: string; title: string; from: FormLengthRow; to: FormLengthRow; fix: FormFix }[] = [];
  for (const r of ready) {
    if (!r.miss) continue;
    const last = runs[runs.length - 1];
    if (last && last.key === r.miss.key) last.to = r;
    else runs.push({ key: r.miss.key, title: r.miss.title.split(',')[0], from: r, to: r, fix: r.miss.fix });
  }
  const where = (run: (typeof runs)[number]) => {
    const lo = RANGE[run.from.key].lo;
    const hi = RANGE[run.to.key].hi;
    if (lo === 0 && hi === Infinity) return 'at every length';
    if (lo === 0) return `inside ${hi} feet`;
    if (hi === Infinity) return `past ${lo} feet`;
    return `from ${lo + 1} to ${hi} feet`;
  };
  const tail =
    runs.length === 0
      ? ''
      : runs.length === 1
        ? ` The miss is the same everywhere: ${runs[0].title.toLowerCase()}.`
        : ` The miss changes: ${runs.map((r) => `${r.title.toLowerCase()} ${where(r)}`).join(', ')}.`;
  const fixes = runs.map((r) => r.fix).filter((f, i, all) => all.findIndex((x) => x.to === f.to) === i).slice(0, 2);
  return { text: head + tail, fixes };
}

export interface FormAfterBad {
  afterFault: { clean: number; n: number; rate: number | null };
  afterClean: { clean: number; n: number; rate: number | null };
  ready: boolean;
}

/** Whether a faulty stroke carries into the very next checked stroke in the same round. */
export function formAfterBad(rounds: Round[]): FormAfterBad {
  let afClean = 0;
  let afN = 0;
  let acClean = 0;
  let acN = 0;

  const real = rounds.filter((r) => r.finished && !r.practice).sort(byPlayed);
  for (const r of real) {
    const seq = [...r.holes]
      .sort((a, b) => a.hole - b.hole)
      .flatMap((h) => h.putts)
      .filter(strokeJudged);
    for (let i = 1; i < seq.length; i++) {
      const prevClean = strokeFaults(seq[i - 1]).length === 0;
      const currClean = strokeFaults(seq[i]).length === 0;
      if (!prevClean) {
        afN++;
        if (currClean) afClean++;
      } else {
        acN++;
        if (currClean) acClean++;
      }
    }
  }

  return {
    afterFault: { clean: afClean, n: afN, rate: afN ? afClean / afN : null },
    afterClean: { clean: acClean, n: acN, rate: acN ? acClean / acN : null },
    ready: afN >= FORM_SPLIT_MIN && acN >= FORM_SPLIT_MIN,
  };
}

export interface FormPairSide {
  clean: number;
  judged: number;
  score: number | null;
}

export interface FormPair {
  a: FormPairSide;
  b: FormPairSide;
  ready: boolean;
}

function pairSide(putts: Putt[]): FormPairSide {
  const judged = putts.length;
  const clean = putts.filter((p) => strokeFaults(p).length === 0).length;
  return { clean, judged, score: judged ? (clean / judged) * 10 : null };
}

/** Front nine (holes 1-9) vs back nine (holes 10-18) Form, from 18-hole rounds only, so a nine-hole round can't load one side. */
export function formByNine(rounds: Round[]): FormPair {
  const real = rounds.filter((r) => r.finished && !r.practice && r.holeCount === 18);
  const front: Putt[] = [];
  const back: Putt[] = [];
  for (const r of real) {
    for (const h of r.holes) {
      const target = h.hole <= 9 ? front : back;
      for (const p of h.putts) if (strokeJudged(p)) target.push(p);
    }
  }
  const a = pairSide(front);
  const b = pairSide(back);
  return { a, b, ready: a.judged >= FORM_SPLIT_MIN && b.judged >= FORM_SPLIT_MIN };
}

/** Tournament vs casual Form. Stays locked until each side has FORM_SPLIT_MIN checked putts. */
export function formByPressure(rounds: Round[]): FormPair {
  const real = rounds.filter((r) => r.finished && !r.practice);
  const tourney: Putt[] = [];
  const casual: Putt[] = [];
  for (const r of real) {
    const target = r.competitive ? tourney : casual;
    for (const h of r.holes) for (const p of h.putts) if (strokeJudged(p)) target.push(p);
  }
  const a = pairSide(tourney);
  const b = pairSide(casual);
  return { a, b, ready: a.judged >= FORM_SPLIT_MIN && b.judged >= FORM_SPLIT_MIN };
}
