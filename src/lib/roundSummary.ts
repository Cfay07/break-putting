import { mistakeStrokes, triggerOn } from './bleed';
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

/**
 * The round in a sentence: what the putting mistakes cost on the card. The shot of the round has
 * its own row under Highlights, so it is not said twice. Built only from the logged putts.
 */
export function roundSummary(round: Round): string | null {
  const holes = round.holes.filter((h) => h.putts.length);
  if (holes.length < 3) return null;
  const mistakes = holes.filter((h) => triggerOn(h));
  const strokes = mistakes.reduce((n, h) => n + mistakeStrokes(h), 0);
  const parts: string[] = [];

  if (!mistakes.length) parts.push('No putting mistakes.');
  else {
    const threes = mistakes.filter((h) => h.putts.length >= 3);
    const shorts = mistakes.filter((h) => h.putts.length < 3);
    const lens = new Set(shorts.map((h) => h.putts[0].d));
    const lipped = shorts.every((h) => h.putts.slice(0, -1).find((p) => !p.made)?.lip);
    const plural = shorts.length > 1 ? 's' : '';
    const what =
      !threes.length && lens.size === 1
        ? lipped
          ? `${[...lens][0]}-foot lip-out${plural} on ${list(shorts.map((h) => h.hole))}`
          : `Missed ${[...lens][0]}-footer${plural} on ${list(shorts.map((h) => h.hole))}`
        : !shorts.length
          ? `Three-putt${threes.length > 1 ? 's' : ''} on ${list(threes.map((h) => h.hole))}`
          : `Mistakes on ${list(mistakes.map((h) => h.hole))}`;
    parts.push(`${what} put ${strokes} ${strokes === 1 ? 'stroke' : 'strokes'} on the card.`);
  }
  return parts.join(' ');
}
