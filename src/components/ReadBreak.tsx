import type { BreakDir } from '../lib/types';

const STOPS = [
  // Reading no break at all is a read, and the commonest miss in the game is missing break that
  // was there. Without this stop that putt could only be logged as untagged.
  { n: 0, label: 'None', bend: 0 },
  { n: 1, label: 'Slight', bend: 5 },
  { n: 2, label: 'Some', bend: 13 },
  { n: 3, label: 'Lots', bend: 23 },
  { n: 4, label: 'Severe', bend: 34 },
] as const;

/**
 * A ball path, not a number scale. A numeric read only means something to someone who puts a
 * number on the slope before putting, and that locks out everyone who does not.
 *
 * The ball sits at the bottom and the hole at the top, both on x=0, so the four stops line up
 * and only the width of the bow changes. The bow goes to the high side, away from the way the
 * putt turns: a left to right putt is started left of the hole and falls back right into it.
 *
 * A quadratic peaks at half its control offset, so a bend of 34 reaches 17 either side. The
 * viewBox runs to 20 so the widest one clears its own stroke instead of being cut off.
 */
function Curve({
  bend,
  dir,
  double,
  on,
}: {
  bend: number;
  dir: BreakDir | undefined;
  /** On a double breaker, the way it turns first: the S bows to that side's high side near the ball. */
  double: BreakDir | null;
  on: boolean;
}) {
  // A double breaker is an S, and only the bend at the hole is being rated, so the low bend is
  // held constant and the high one grows. The stops then differ in exactly the thing the scale
  // is asking about. No break is drawn dead straight whatever the putt did.
  const d =
    bend === 0
      ? 'M 0 32.5 L 0 9.5'
      : double
        ? `M 0 32.5 C ${double === 'L→R' ? -9 : 9} 25 ${double === 'L→R' ? bend : -bend} 15 0 9.5`
        : `M 0 32.5 Q ${dir === 'L→R' ? -bend : bend} 19 0 9.5`;
  return (
    <svg width="40" height="40" viewBox="-20 0 40 40" aria-hidden="true">
      <circle cx="0" cy="6" r="3" fill="none" stroke="currentColor" strokeWidth="1.3" opacity={on ? 1 : 0.5} />
      <path
        d={d}
        fill="none"
        stroke="currentColor"
        strokeWidth={on ? 2.6 : 2}
        strokeLinecap="round"
        opacity={on ? 1 : 0.5}
      />
      <circle cx="0" cy="35" r="2.4" fill="currentColor" opacity={on ? 1 : 0.5} />
    </svg>
  );
}

export function ReadBreak({
  dirs,
  readAs,
  brokeAs,
  wrongWay,
  onPick,
}: {
  dirs: BreakDir[];
  readAs: number | undefined;
  brokeAs: number | undefined;
  wrongWay: boolean;
  onPick: (readAs: number | undefined, brokeAs: number | undefined, wrongWay: boolean) => void;
}) {
  // A double breaker turns both ways, so there is no single side to bow it to: it gets an S.
  const lr = dirs.includes('L→R');
  const rl = dirs.includes('R→L');
  const double = lr && rl;
  // Tagged straight means it did not turn. The scale then records break that was read and was
  // never there, which is the one read error the app could not hold before.
  const straight = !lr && !rl;
  const dir = double ? undefined : lr ? 'L→R' : 'R→L';
  // Taps are kept in order, so the first side tapped is the way it turned first.
  const firstSide = double ? (dirs.find((d) => d === 'L→R' || d === 'R→L') ?? null) : null;

  const actual = readAs === undefined ? undefined : (brokeAs ?? readAs);

  const tapRead = (n: number) => {
    if (n === readAs) return onPick(undefined, undefined, false);
    onPick(n, brokeAs === n ? undefined : brokeAs, wrongWay && n !== 0);
  };
  const tapBroke = (n: number) => {
    if (readAs === undefined) return;
    onPick(readAs, n === readAs ? undefined : n, false);
  };
  // Only ever the second answer: it says what the putt did, not what was seen.
  const tapWrongWay = () => onPick(readAs, undefined, !wrongWay);

  const status =
    readAs === undefined
      ? null
      : straight
        ? readAs === 0
          ? 'Read it straight, and it was'
          : 'Read break that was not there'
        : wrongWay
          ? 'It broke the other way'
          : brokeAs === undefined || brokeAs === readAs
            ? 'Read it right'
            : `${brokeAs > readAs ? 'Under' : 'Over'}-read by ${Math.abs(brokeAs - readAs) === 1 ? 'a notch' : `${Math.abs(brokeAs - readAs)} notches`}`;

  const row = (which: 'read' | 'broke') =>
    STOPS.map((st) => {
      const on = which === 'read' ? st.n === readAs : !wrongWay && st.n === actual;
      return (
        <button
          key={st.n}
          type="button"
          className={on ? `brk-cell ${which}` : 'brk-cell'}
          aria-pressed={on}
          aria-label={`${which === 'read' ? 'Read' : 'Broke'} ${st.label}`}
          disabled={which === 'broke' && readAs === undefined}
          onClick={() => (which === 'read' ? tapRead(st.n) : tapBroke(st.n))}
        >
          <Curve bend={st.bend} dir={dir} double={firstSide} on={on} />
        </button>
      );
    });

  return (
    <div className="brk">
      <div className="brk-grid">
        <span />
        {STOPS.map((st) => (
          <span key={st.n} className="brk-col">
            {st.label}
          </span>
        ))}
        <span className="brk-k">
          You read<small>before</small>
        </span>
        {row('read')}
        {!straight && (
          <>
            <span className="brk-k">
              It broke<small>after</small>
            </span>
            {row('broke')}
          </>
        )}
      </div>
      {readAs === undefined ? (
        <p className="brk-hint">
          {double
            ? 'It turns both ways, so rate the break over the last few feet, the one that decides it.'
            : 'Tap how the break looked before you hit it.'}
        </p>
      ) : (
        <div className="brk-chips">
          {status && <span className="brk-status">{status}</span>}
          {!straight && readAs !== 0 && (
            <button type="button" className={wrongWay ? 'brk-flip on' : 'brk-flip'} aria-pressed={wrongWay} onClick={tapWrongWay}>
              <svg width="14" height="10" viewBox="0 0 14 10" aria-hidden="true">
                <path d="M1 3h11M9 0.5 12 3 9 5.5M13 7H2M5 4.5 2 7l3 2.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              It broke the other way
            </button>
          )}
        </div>
      )}
    </div>
  );
}
