import type { MissDir } from '../lib/types';

/**
 * Which way the last miss went, laid out the way it finished around the cup. One optional tap:
 * ignore it and the next putt carries on, and nothing is ever asked twice. This is what lets
 * practice find a pattern without a round.
 */
export function MissWhich({ value, onPick }: { value?: MissDir; onPick: (d: MissDir) => void }) {
  const btn = (k: MissDir, label: string) => (
    <button type="button" className={`mw-${k}`} aria-pressed={value === k} onClick={() => onPick(k)}>
      {label}
    </button>
  );
  return (
    <div className="miss-which" role="group" aria-label="Which way did it miss">
      <div className="mw-head">
        <span>Last one missed. Which way?</span>
        <small>optional</small>
      </div>
      <div className="mw-pad">
        {btn('long', 'Long')}
        {btn('left', 'Left')}
        <span className="mw-cup" aria-hidden="true">
          <svg width="30" height="16" viewBox="0 0 30 16">
            <circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" strokeWidth="2" />
            <circle cx="21" cy="8" r="6.5" fill="currentColor" />
          </svg>
        </span>
        {btn('right', 'Right')}
        {btn('short', 'Short')}
      </div>
    </div>
  );
}
