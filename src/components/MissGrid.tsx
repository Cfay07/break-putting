import type { MissSide, Speed } from '../lib/types';

const SIDES: MissSide[] = ['high', 'online', 'low'];
const SPEEDS: Speed[] = ['short', 'good', 'long'];

const SIDE_LABEL: Record<MissSide, string> = { high: 'High', online: 'On line', low: 'Low' };
const SPEED_LABEL: Record<Speed, string> = { short: 'Short', good: 'Good', long: 'Long' };

/** Plain English for the cell you picked, so the grid never has to be decoded. */
function readout(side: MissSide | undefined, speed: Speed | undefined): string {
  if (!side || !speed) return 'Tap where it finished';
  if (side === 'online') {
    return speed === 'good' ? 'Dead on line, right speed. A lip-out.' : `On line but ${speed}`;
  }
  if (speed === 'good') return `${SIDE_LABEL[side]} side, right speed`;
  return `${SIDE_LABEL[side]} and ${speed}`;
}

/**
 * One tap instead of two. Side and speed were separate pickers, which cost two taps on every
 * missed putt and hid the thing that actually diagnoses a miss: the combination. High and short
 * is a bad read, high and long is too much pace through the break, and neither picker said so
 * on its own.
 *
 * Laid out the way the putt finished. High above the hole, low below, short on the left and
 * long on the right.
 */
const WORD: Record<string, string> = { high: 'High', low: 'Low', short: 'Short', long: 'Long' };

function cellLabel(side: MissSide, speed: Speed): string {
  if (side === 'online' && speed === 'good') return 'Lip-out';
  if (side === 'online') return WORD[speed]!;
  if (speed === 'good') return WORD[side]!;
  return `${WORD[side]} · ${WORD[speed]}`;
}

/** The ball against the cup, as you stood over it: short before the cup, long past it. */
function MissIcon({ side, speed }: { side: MissSide; speed: Speed }) {
  const lip = side === 'online' && speed === 'good';
  const bx = 14 + (speed === 'short' ? -7 : speed === 'long' ? 7 : 0);
  const by = 9 + (side === 'high' ? -6 : side === 'low' ? 6 : 0);
  return (
    <svg width="28" height="18" viewBox="0 0 28 18" aria-hidden="true">
      <circle cx="14" cy="9" r="4" fill="none" stroke="currentColor" strokeWidth="1.6" />
      {lip ? <circle cx="17" cy="6" r="3.4" fill="currentColor" /> : <circle cx={bx} cy={by} r="2.6" fill="currentColor" />}
    </svg>
  );
}

export function MissGrid({
  side,
  speed,
  onPick,
}: {
  side: MissSide | undefined;
  speed: Speed | undefined;
  onPick: (side: MissSide | undefined, speed: Speed | undefined) => void;
}) {
  return (
    <div>
      <div className="miss-grid">
        {SIDES.map((sd) =>
          SPEEDS.map((sp) => {
            const on = side === sd && speed === sp;
            return (
              <button
                key={`${sd}-${sp}`}
                type="button"
                className={on ? 'mg-cell on' : 'mg-cell'}
                aria-pressed={on}
                aria-label={`${SIDE_LABEL[sd]} and ${SPEED_LABEL[sp]}`}
                onClick={() => (on ? onPick(undefined, undefined) : onPick(sd, sp))}
              >
                <MissIcon side={sd} speed={sp} />
                <span>{cellLabel(sd, sp)}</span>
              </button>
            );
          }),
        )}
      </div>
      <p className={side && speed ? 'small mg-read on' : 'small mg-read'}>{readout(side, speed)}</p>
    </div>
  );
}
