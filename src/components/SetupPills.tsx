import { useState } from 'react';
import { GREEN_SPEED_LABELS, GREEN_SPEED_STIMP, type Round } from '../lib/types';
import { greensLevel } from '../lib/greens';
import { Sheet } from './Sheet';

type Word = 'Easy' | 'Average' | 'Tough' | 'Very tough';

/** Slope is measured against 113, the standard course, for a bogey golfer. */
export function courseWord(slope: number): Word {
  return slope <= 113 ? 'Easy' : slope < 125 ? 'Average' : slope < 135 ? 'Tough' : 'Very tough';
}

const SPEED: Record<string, number> = { slow: 0, medium: 1, fast: 2, glass: 3 };

/**
 * How hard the greens were to putt that day, from whatever is known: speed, the surface (bumpy or
 * aerated) and, where there is a map, how much the greens tilt. Each scores 0 to 3; the word is
 * the average, so a day with only a speed tag still gets one, read from that alone.
 */
export function greensDay(round: Pick<Round, 'greenSpeed' | 'bumpy' | 'aerated'>, tilt: number | null) {
  const parts: number[] = [];
  if (round.greenSpeed) parts.push(SPEED[round.greenSpeed]);
  if (round.aerated) parts.push(3);
  else if (round.bumpy) parts.push(round.bumpy === 3 ? 2.5 : round.bumpy === 2 ? 1 : 0);
  if (tilt !== null) parts.push({ Gentle: 0, Moderate: 1, Hard: 2, Severe: 3 }[greensLevel(tilt)]);
  if (!parts.length) return null;
  const avg = parts.reduce((a, b) => a + b, 0) / parts.length;
  const word: Word = avg < 0.75 ? 'Easy' : avg < 1.5 ? 'Average' : avg < 2.25 ? 'Tough' : 'Very tough';
  return word;
}

/**
 * Two words on the round page: how hard the course was and how hard the greens were. The numbers
 * behind each are one tap away, for the people who read slope and rating and the ones who don't.
 */
export function SetupPills({
  round,
  rated,
  tilt,
  onScout,
}: {
  round: Round;
  rated: { rating: number; slope: number } | null;
  tilt: number | null;
  onScout?: () => void;
}) {
  const [open, setOpen] = useState<'course' | 'greens' | null>(null);
  const greens = greensDay(round, tilt);
  const surface = round.aerated ? 'Aerated' : round.bumpy ? { 1: 'Smooth', 2: 'Average', 3: 'Bumpy' }[round.bumpy] : null;
  return (
    <>
      {rated && (
        <button type="button" className="status-tag rd-setup" onClick={() => setOpen('course')}>
          Course: {courseWord(rated.slope)}
        </button>
      )}
      {greens && (
        <button type="button" className="status-tag rd-setup" onClick={() => setOpen('greens')}>
          Greens: {greens}
        </button>
      )}
      {open === 'course' && rated && (
        <Sheet title={`Course: ${courseWord(rated.slope)}`} onClose={() => setOpen(null)}>
          <div className="setup-rows">
            <div>
              <span>Rating</span>
              <b className="num">{rated.rating.toFixed(1)}</b>
            </div>
            <div>
              <span>Slope</span>
              <b className="num">{rated.slope}</b>
            </div>
          </div>
          <p className="small muted setup-note">
            Rating is what a scratch golfer shoots from these tees. Slope says how much harder it plays for everyone
            else: 113 is the standard course, and the higher it goes the more a bad day costs.
          </p>
        </Sheet>
      )}
      {open === 'greens' && greens && (
        <Sheet title={`Greens: ${greens}`} onClose={() => setOpen(null)}>
          <div className="setup-rows">
            {round.greenSpeed && (
              <div>
                <span>Speed</span>
                <b>
                  {GREEN_SPEED_LABELS[round.greenSpeed]} <small>stimp {GREEN_SPEED_STIMP[round.greenSpeed]}</small>
                </b>
              </div>
            )}
            {surface && (
              <div>
                <span>Surface</span>
                <b>{surface}</b>
              </div>
            )}
            {tilt !== null && (
              <div>
                <span>Contours</span>
                <b>
                  {greensLevel(tilt)} <small>{tilt.toFixed(1)}% average tilt</small>
                </b>
              </div>
            )}
          </div>
          <p className="small muted setup-note">
            From what you tagged when you started the round
            {tilt !== null ? ' and the green maps for the holes you played' : ''}. Tag speed and the surface when you
            start a round and this fills in.
          </p>
          {tilt !== null && onScout && (
            <button type="button" className="btn btn-wide" onClick={() => (setOpen(null), onScout())}>
              Scout the greens
            </button>
          )}
        </Sheet>
      )}
    </>
  );
}
