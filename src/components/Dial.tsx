import { useMemo, useState } from 'react';
import { DIAL_MAX, dialAt, dialEnds, type DialPutt } from '../lib/dial';
import { fmtDate } from '../lib/format';
import { go } from '../lib/router';
import type { Round } from '../lib/types';
import { TopicHero, Tiles, type Tile } from './TopicHero';

const KEY = 'break.dial';

function readFt(): number {
  try {
    const n = Number(localStorage.getItem(KEY));
    return n >= 1 && n <= DIAL_MAX ? n : 5;
  } catch {
    return 5;
  }
}

/** Dial in a length and see what you make from there, in the filtered rounds. */
export function Dial({ rounds, half }: { rounds: Round[]; half: number | null }) {
  const [ft, setFt] = useState(readFt);
  const read = useMemo(() => dialAt(rounds, ft), [rounds, ft]);
  const ends = useMemo(() => dialEnds(rounds), [rounds]);
  const pick = (n: number) => {
    setFt(n);
    try {
      localStorage.setItem(KEY, String(n));
    } catch {
      // Private mode: the dial just starts at 5 ft next time.
    }
  };
  const span = read.lo === read.hi ? `${read.d} ft` : `${read.lo} to ${read.hi} ft`;
  const at = (p: DialPutt | null, label: string): Tile | null =>
    p && {
      key: label,
      value: `${p.d} ft`,
      label,
      sub: `${fmtDate(p.date)}, hole ${p.hole}`,
      onClick: () => go(`/round/${p.roundId}/hole/${p.hole}`),
    };
  const tiles = [
    {
      key: 'dial',
      value: read.tried ? `${Math.round((read.made / read.tried) * 100)}%` : '--',
      label: `From ${ft} ft`,
      sub: read.tried ? `${read.made} of ${read.tried}${read.lo === read.hi ? '' : `, ${span}`}` : 'none yet',
    },
    at(ends.shortestMiss, 'Shortest miss'),
    at(ends.longestMake, 'Longest make'),
  ].filter((t): t is Tile => !!t);

  return (
    <>
      {half !== null && <TopicHero value={`${half.toFixed(1)} ft`} label="50% from" sub="Where half your first putts go in." />}
      <Tiles tiles={tiles} />
      <label className="dial">
        <span>Slide to pick the length</span>
        <input
          type="range"
          min={1}
          max={DIAL_MAX}
          step={1}
          value={ft}
          onChange={(e) => pick(Number(e.target.value))}
          aria-label="Distance in feet"
          className="dial-range"
        />
        <span className="dial-ft">
          <i>1 ft</i>
          <i>10</i>
          <i>20</i>
          <i>{DIAL_MAX} ft</i>
        </span>
      </label>
    </>
  );
}
