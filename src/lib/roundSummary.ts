import { mistakeStrokes, triggerOn } from './bleed';
import { statsForHoles } from './stats';
import type { Round } from './types';

const list = (ns: number[]) => (ns.length === 1 ? `${ns[0]}` : `${ns.slice(0, -1).join(', ')} and ${ns[ns.length - 1]}`);

/**
 * "The Club At Strawberry Creek" reads as "Strawberry Creek": the name you would say out loud.
 * Tees, nines and the club's legal suffix belong on the round page, not in every title.
 */
export function shortCourse(name: string | undefined): string {
  return (name ?? '')
    .replace(/\s*\(.*?\)/g, '')
    .replace(/\s*·.*$/, '')
    .replace(/^The Club At /i, '')
    .replace(/\s+(Golf|Country)\s+(Course|Club|Links)$/i, '')
    .replace(/\s+(Golf\s+)?Links$/i, '')
    .replace(/\s+Golf$/i, '')
    .trim();
}

/** "On bumpy, aerated greens, " from what was marked for the round, or nothing when neither was. */
export function greensWord(round: Pick<Round, 'bumpy' | 'aerated'>): string | null {
  const parts = [round.bumpy === 3 ? 'bumpy' : null, round.aerated ? 'aerated' : null].filter(Boolean);
  return parts.length ? `${parts.join(', ')} greens` : null;
}

/** What the putting mistakes put on the card, and how much of the day the surface had a hand in. */
export interface SummaryParts {
  /** Null on a round with no putting mistakes. */
  mistakes: { strokes: number; what: string } | null;
  lips: { n: number; greens: string | null; cost: number; lost: number } | null;
}

/**
 * A putt that started on line at good speed and still lipped out is the one the surface had the
 * most say in. Nothing is taken off the number: this says how much of it came on those holes, so
 * a bumpy day reads as one without the app inventing what the greens cost.
 */
function lipParts(round: Round, baseline: [number, number][]): SummaryParts['lips'] {
  const holes = round.holes.filter((h) =>
    h.putts.some((p) => p.lip && !p.made && p.missSide === 'online' && p.speed === 'good'),
  );
  if (holes.length < 2) return null;
  const total = statsForHoles(round.holes, baseline).sg;
  const onLips = statsForHoles(holes, baseline).sg;
  if (total >= 0 || onLips >= 0) return null;
  return { n: holes.length, greens: greensWord(round), cost: -onLips, lost: -total };
}

/**
 * The round in two facts: what the putting mistakes cost on the card, and on a rough day how much
 * of what was lost came on lip-outs the surface caused. The shot of the round has its own row
 * under Highlights, so it is not said twice. Built only from the logged putts.
 */
export function summaryParts(round: Round, baseline?: [number, number][]): SummaryParts | null {
  const holes = round.holes.filter((h) => h.putts.length);
  if (holes.length < 3) return null;
  const mistakes = holes.filter((h) => triggerOn(h));
  const strokes = mistakes.reduce((n, h) => n + mistakeStrokes(h), 0);
  let what = '';
  if (mistakes.length) {
    const threes = mistakes.filter((h) => h.putts.length >= 3);
    const shorts = mistakes.filter((h) => h.putts.length < 3);
    const lens = new Set(shorts.map((h) => h.putts[0].d));
    const lipped = shorts.every((h) => h.putts.slice(0, -1).find((p) => !p.made)?.lip);
    const plural = shorts.length > 1 ? 's' : '';
    what =
      !threes.length && lens.size === 1
        ? lipped
          ? `${[...lens][0]}-foot lip-out${plural} on ${list(shorts.map((h) => h.hole))}`
          : `Missed ${[...lens][0]}-footer${plural} on ${list(shorts.map((h) => h.hole))}`
        : !shorts.length
          ? `Three-putt${threes.length > 1 ? 's' : ''} on ${list(threes.map((h) => h.hole))}`
          : `Mistakes on ${list(mistakes.map((h) => h.hole))}`;
  }
  return {
    mistakes: mistakes.length ? { strokes, what } : null,
    lips: baseline ? lipParts(round, baseline) : null,
  };
}

/** The same two facts as one sentence, for places that need plain text. */
export function roundSummary(round: Round, baseline?: [number, number][]): string | null {
  const p = summaryParts(round, baseline);
  if (!p) return null;
  const parts = [
    p.mistakes
      ? `${p.mistakes.what} put ${p.mistakes.strokes} ${p.mistakes.strokes === 1 ? 'stroke' : 'strokes'} on the card.`
      : 'No putting mistakes.',
  ];
  if (p.lips)
    parts.push(
      `${p.lips.greens ? `On ${p.lips.greens}, ` : ''}${p.lips.n} putts lipped out on line at good speed. Those ${p.lips.n} holes cost ${p.lips.cost.toFixed(2)} of the ${p.lips.lost.toFixed(2)} lost.`,
    );
  return parts.join(' ');
}
