import { useState } from 'react';
import { GREEN_SPEED_LABELS, GREEN_SPEED_STIMP, type Round } from '../lib/types';
import { greensLevel, ROLLING_CM } from '../lib/greens';
import { Sheet } from './Sheet';

/**
 * How the greens were, in plain words and only from what is known: the speed and the surface you
 * tagged when you started, and the slopes where the course has green maps. No verdict on top.
 */
type Shape = { typical: number; humps: number } | null;

/** "Moderate, rolling slopes": typical slope in a word, rolling when the greens have big humps. */
export const slopesWords = (s: { typical: number; humps: number }) =>
  `${greensLevel(s.typical)}${s.humps >= ROLLING_CM ? ', rolling' : ''} slopes`;

export function greensWords(round: Pick<Round, 'greenSpeed' | 'bumpy' | 'aerated'>, shape: Shape): string[] {
  const words: string[] = [];
  if (round.greenSpeed) words.push(GREEN_SPEED_LABELS[round.greenSpeed]);
  if (round.aerated) words.push('Aerated');
  else if (round.bumpy === 3) words.push('Bumpy');
  else if (round.bumpy === 1) words.push('Smooth');
  if (shape) words.push(slopesWords(shape));
  return words;
}

/**
 * Two quiet pills on the round page: the tee's rating and slope as numbers, and how the greens
 * were. Each opens the numbers behind it.
 */
export function SetupPills({
  round,
  rated,
  shape,
  onScout,
}: {
  round: Round;
  rated: { rating: number; slope: number } | null;
  shape: Shape;
  onScout?: () => void;
}) {
  const [open, setOpen] = useState<'course' | 'greens' | null>(null);
  const words = greensWords(round, shape);
  const surface = round.aerated ? 'Aerated' : round.bumpy ? { 1: 'Smooth', 2: 'Average', 3: 'Bumpy' }[round.bumpy] : null;
  return (
    <>
      {rated && (
        <button type="button" className="status-tag rd-setup" onClick={() => setOpen('course')}>
          Rating {rated.rating.toFixed(1)} · Slope {rated.slope}
        </button>
      )}
      {words.length > 0 && (
        <button type="button" className="status-tag rd-setup" onClick={() => setOpen('greens')}>
          Greens: {words.join(' · ')}
        </button>
      )}
      {open === 'course' && rated && (
        <Sheet title="Rating and slope" onClose={() => setOpen(null)}>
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
            Rating is what a scratch golfer shoots from these tees. Slope is how much harder it plays for everyone
            else: 113 is the standard course, and higher plays harder.
          </p>
        </Sheet>
      )}
      {open === 'greens' && words.length > 0 && (
        <Sheet title="The greens" onClose={() => setOpen(null)}>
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
                <span>Condition</span>
                <b>{surface}</b>
              </div>
            )}
            {shape && (
              <div>
                <span>Slopes</span>
                <b>
                  {slopesWords(shape).replace(/ slopes$/, '')} <small>{shape.typical.toFixed(1)}% typical slope</small>
                </b>
              </div>
            )}
          </div>
          <p className="small muted setup-note">
            Speed and condition are what you tagged when you started the round
            {shape ? '; slopes come from the green maps for the holes you played, as the slope a putt typically sits on' : ''}.
          </p>
          {onScout && round.course && (
            <button type="button" className="btn btn-wide" onClick={() => (setOpen(null), onScout())}>
              {shape ? 'Scout greens & pocket book' : 'Green notes & pocket book'}
            </button>
          )}
        </Sheet>
      )}
    </>
  );
}
