import { bleedRow, type Bleed } from '../lib/bleed';
import { Bandaid } from './Bandaid';

export const Drop = ({ size = 12, label }: { size?: number; label?: string }) => (
  <svg
    className="drop-mark"
    width={size * 0.82}
    height={size}
    viewBox="0 0 16 18"
    role={label ? 'img' : undefined}
    aria-label={label}
    aria-hidden={label ? undefined : true}
  >
    <path d="M8 1c3.2 3.9 5.5 6.7 5.5 9.7a5.5 5.5 0 0 1-11 0C2.5 7.7 4.8 4.9 8 1z" fill="var(--red)" />
  </svg>
);

/** Each putting mistake as a row, in order: what happened, what followed, and the strokes it cost. */
export function MistakeRows({ bleeds }: { bleeds: Bleed[] }) {
  return (
    <div className="mr-card">
      {bleeds.map((b) => {
        const row = bleedRow(b);
        return (
          <div key={b.triggerHole} className="mr-row">
            <span className="mr-icon">
              <Drop size={14} />
            </span>
            <span className="mr-what">
              <strong>{row.what}</strong>
              {row.after && <small>{row.after}</small>}
            </span>
            <span className="mr-cost">
              <b className="num">+{b.shots}</b>
              <small>{b.shots === 1 ? 'stroke' : 'strokes'}</small>
            </span>
          </div>
        );
      })}
      <div className="sc-legend mr-legend">
        <span>
          <Drop size={11} />a putting mistake
        </span>
        <span>
          <i className="bled-dot" aria-hidden="true" />
          over par after it
        </span>
        <span>
          <Bandaid />
          the par that ended it
        </span>
      </div>
    </div>
  );
}
