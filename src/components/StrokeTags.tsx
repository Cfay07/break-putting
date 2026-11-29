import { onOf, strokeSaved, tapClean, tapFault, isClean, type Fault } from '../lib/strokeTap';
import type { Putt } from '../lib/types';

const ROWS: { k: string; faults: { f: Fault; label: string }[] }[] = [
  { k: 'Face', faults: [{ f: 'toe', label: 'Toe' }, { f: 'heel', label: 'Heel' }] },
  { k: 'Line', faults: [{ f: 'pull', label: 'Pulled' }, { f: 'push', label: 'Pushed' }] },
  { k: 'Pace', faults: [{ f: 'decel', label: 'Decel' }, { f: 'accel', label: 'Accel' }] },
  { k: 'Mind', faults: [{ f: 'uncommitted', label: 'Not committed' }] },
];

/**
 * How the putt was hit. One tap either way: Clean, or the thing that went wrong. Only faults are
 * buttons, because the good answer in the middle of every row was a fourth of the screen and
 * left people unsure whether all four rows had to be filled in. The line under it says exactly
 * what was saved.
 */
export function StrokeTags({ putt, onPatch }: { putt: Partial<Putt>; onPatch: (patch: Partial<Putt>) => void; selClass?: string }) {
  const clean = isClean(putt);
  const saved = strokeSaved(putt);
  return (
    <div className="stk">
      <div className="stk-head">
        <span>The stroke</span>
      </div>
      <button type="button" className={clean ? 'stk-clean on' : 'stk-clean'} aria-pressed={clean} onClick={() => onPatch(tapClean(putt))}>
        <svg width="14" height="12" viewBox="0 0 12 10" aria-hidden="true">
          <path d="M1 5l3.5 3.5L11 1.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Clean, nothing wrong
      </button>
      <p className="stk-hint">Or tap what went wrong. The rest is saved as good.</p>
      {ROWS.map((row) => (
        <div className="stk-row" key={row.k}>
          <span className="stk-k">{row.k}</span>
          <div className="stk-faults" role="group" aria-label={row.k}>
            {row.faults.map(({ f, label }) => (
              <button
                key={f}
                type="button"
                aria-pressed={!!putt.executionAssessed && onOf(putt, f)}
                onClick={() => onPatch(tapFault(putt, f))}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      ))}
      {saved && <p className="stk-saved">{saved}</p>}
    </div>
  );
}
