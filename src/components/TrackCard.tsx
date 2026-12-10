import { Mark } from './ScoreMark';
import { holeVsPar, holedOut, type Round } from '../lib/types';

/**
 * The live scorecard on the hole close screen: the nine you are on, a mark per hole, putts under
 * it. Tapping a hole goes there, which is how you fix one. Quiet and practice rounds show putts
 * only, since the score is what those hide or never had.
 */
export function TrackCard({
  round,
  now,
  next,
  showScore,
  onPick,
}: {
  round: Round;
  now: number;
  next?: number;
  showScore: boolean;
  onPick: (hole: number) => void;
}) {
  const nineCount = round.holeCount > 9;
  const back = nineCount && now > 9;
  const holes = round.holes.filter((h) => (back ? h.hole > 9 : h.hole <= 9));
  const played = holes.filter((h) => holedOut(h) || h.putts.some((p) => p.made));
  const strokes = played.reduce((s, h) => s + (h.strokes ?? 0), 0);
  const putts = played.reduce((s, h) => s + h.putts.length, 0);
  const allScored = played.length > 0 && played.every((h) => h.strokes !== undefined);

  return (
    <div className="tcard">
      <div className="tcard-head">
        <span>{nineCount ? (back ? 'Back nine' : 'Front nine') : 'Your card'}</span>
        <small>Tap a hole to fix it</small>
      </div>
      <div className="tcard-grid">
        {holes.map((h) => {
          const done = holedOut(h) || h.putts.some((p) => p.made);
          const cls = h.hole === now ? 'now' : h.hole === next ? 'next' : done ? undefined : 'todo';
          return (
            <button key={h.hole} type="button" className={cls} aria-label={`Hole ${h.hole}`} onClick={() => onPick(h.hole)}>
              <small>{h.hole}</small>
              {showScore && (
                <span className="sc num">
                  {done && h.strokes !== undefined ? (
                    <Mark strokes={h.strokes} vsPar={holeVsPar(h)} />
                  ) : h.hole === next ? (
                    <i />
                  ) : (
                    <span className="tcard-dash">—</span>
                  )}
                </span>
              )}
              <em className="num">{done ? h.putts.length : ''}</em>
            </button>
          );
        })}
        <div className="tcard-tot">
          <small>{nineCount ? (back ? 'In' : 'Out') : 'Tot'}</small>
          {showScore && <b className="num">{allScored ? strokes : '—'}</b>}
          <em className="num">{played.length ? putts : ''}</em>
        </div>
      </div>
    </div>
  );
}
