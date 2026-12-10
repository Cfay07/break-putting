import { statsForHoles } from './stats';
import { breakDirsOf, type Putt, type Round } from './types';

/**
 * Form is a count. Every putt whose stroke you looked at is either clean or it is not, and the
 * score is the share that were clean, out of ten. A clean stroke is one where nothing you
 * controlled with the putter was off: no push, pull, decel, accel, toe, heel, and you were
 * committed. What the ball did after that is strokes gained's job, so a lip-out is never a fault
 * on its own and a stroke that dropped is not cleaner for dropping.
 *
 * The read is scored on its own line. A misread with a perfect stroke is a good stroke on the
 * wrong line, and folding the two together hid which one went wrong.
 */

/** Putts this short never reach the tagging screen, so they carry no stroke. */
const TAP_IN = 2;
/** Fewer judged putts than this and one bad stroke swings the number by two points. */
export const MIN_JUDGED_PUTTS = 6;

/** What was off on the stroke, in the words the tagging screen uses. Empty means clean. */
export function strokeFaults(p: Putt): string[] {
  const out: string[] = [];
  if (p.push) out.push('pushed');
  if (p.pull) out.push('pulled');
  if (p.decel) out.push('decel');
  if (p.accel) out.push('accel');
  if (p.strike === 'toe') out.push('toe');
  if (p.strike === 'heel') out.push('heel');
  if (p.uncommitted) out.push('not committed');
  return out;
}

/**
 * Whether the whole stroke was checked: the face, the line, the pace and the commit, flagged when
 * the putt was logged. A strike tag alone does not count. Before Oct 30 faults were only tagged on
 * misses and strikes were tagged on their own, so a putt looked clean just because nobody checked
 * its line or pace, and those rounds scored a Form off half the stroke.
 */
export function strokeJudged(p: Putt): boolean {
  return p.d > TAP_IN && !!p.executionAssessed;
}

/** Right, wrong, or nothing to judge. A read left half-finished on a breaking putt is nothing. */
export function readOf(p: Putt): 'right' | 'wrong' | null {
  if (p.readAs === undefined) return p.wrongWay ? 'wrong' : null;
  const dirs = breakDirsOf(p);
  const neverTurned = !dirs.includes('L→R') && !dirs.includes('R→L');
  if (!neverTurned && p.readAs === 0 && p.brokeAs === undefined) return null;
  const wrong = !!p.wrongWay || (neverTurned && p.readAs > 0) || (p.brokeAs !== undefined && p.brokeAs !== p.readAs);
  return wrong ? 'wrong' : 'right';
}

/**
 * One colour per band, and a word with it. The cutoffs were checked against real rounds once
 * misreads came out: tagged rounds land between 4 and 8, so the bands split where rounds do.
 */
export const FORM_BANDS = [
  { min: 8, name: 'Dark green', word: 'Sharp', ink: 'var(--form-sharp)' },
  { min: 6, name: 'Green', word: 'Solid', ink: 'var(--form-solid)' },
  { min: 4, name: 'Amber', word: 'Fair', ink: 'var(--form-fair)' },
  { min: 2, name: 'Red', word: 'Loose', ink: 'var(--form-loose)' },
  { min: 0, name: 'Dark red', word: 'Off', ink: 'var(--form-off)' },
] as const;

export function formBand(score: number) {
  return FORM_BANDS.find((b) => score >= b.min) ?? FORM_BANDS[FORM_BANDS.length - 1];
}

export interface FormPutt {
  hole: number;
  /** Which putt on the hole, from 0. */
  i: number;
  p: Putt;
  faults: string[];
  read: 'right' | 'wrong' | null;
}

export interface Form {
  score: number;
  clean: number;
  judged: number;
  /** Every putt with a judged stroke or a judged read, in the order they were hit. */
  putts: FormPutt[];
  /** Per played hole: clean when every judged stroke on it was, null when none was judged. */
  holes: { hole: number; clean: boolean | null }[];
  read: { right: number; of: number; wrongHoles: number[] };
  /** Putts that caught the cup and stayed out. Shown so you know they were left out of the count. */
  lips: { hole: number; d: number; clean: boolean }[];
  /** Strokes gained per eighteen, kept so the Stats trial can check Form is not just this again. */
  sg18: number;
}

export function formOf(round: Round, baseline: [number, number][]): Form | null {
  const putts: FormPutt[] = [];
  const holes: Form['holes'] = [];
  for (const h of round.holes) {
    if (!h.putts.length) continue;
    let clean: boolean | null = null;
    for (const [i, p] of h.putts.entries()) {
      const judged = strokeJudged(p);
      const faults = judged ? strokeFaults(p) : [];
      const read = p.d > TAP_IN ? readOf(p) : null;
      if (judged) clean = (clean ?? true) && !faults.length;
      if (judged || read) putts.push({ hole: h.hole, i, p, faults, read });
    }
    holes.push({ hole: h.hole, clean });
  }
  const judged = putts.filter((x) => strokeJudged(x.p));
  if (judged.length < MIN_JUDGED_PUTTS) return null;
  const clean = judged.filter((x) => !x.faults.length).length;

  const reads = putts.filter((x) => x.read);
  const wrongHoles = [...new Set(reads.filter((x) => x.read === 'wrong').map((x) => x.hole))];

  const lips = round.holes.flatMap((h) =>
    h.putts
      .filter((p) => p.lip && !p.made)
      .map((p) => ({ hole: h.hole, d: p.d, clean: strokeJudged(p) && !strokeFaults(p).length })),
  );

  const s = statsForHoles(round.holes, baseline);
  const sg18 = s.holesPlayed ? (s.sg / s.holesPlayed) * 18 : 0;

  return {
    score: (clean / judged.length) * 10,
    clean,
    judged: judged.length,
    putts,
    holes,
    read: { right: reads.filter((x) => x.read === 'right').length, of: reads.length, wrongHoles },
    lips,
    sg18,
  };
}

/** "Hit it OK, read it well." The stroke from the band, the read from its own share. */
export function formVerdict(form: Form): string {
  const hit = { Sharp: 'Hit it great', Solid: 'Hit it well', Fair: 'Hit it OK', Loose: 'Hit it loose', Off: 'Didn’t hit it well' }[
    formBand(form.score).word
  ];
  if (form.read.of < 3) return `${hit}.`;
  const share = form.read.right / form.read.of;
  const read = share >= 0.75 ? 'read it well' : share >= 0.5 ? 'read some of them' : 'misread too many';
  return `${hit}, ${read}.`;
}
