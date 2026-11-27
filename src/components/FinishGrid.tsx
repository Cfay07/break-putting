import type { MissCell } from '../lib/stats';

const ROWS = [
  ['long', 'Long'],
  ['good', 'Right pace'],
  ['short', 'Short'],
] as const;
const SIDES = ['low', 'online', 'high'] as const;

/**
 * Where the misses finished, seen from where you stand: past the hole at the top, short at the
 * bottom, the cup in the middle square. The three fullest squares get an outline.
 */
export function FinishGrid({ judged, cells }: { judged: number; cells: Record<MissCell, number> }) {
  if (!judged) return null;
  const pct = (n: number) => `${Math.round((n / judged) * 100)}%`;
  const top = new Set(
    (Object.entries(cells) as [MissCell, number][])
      .filter(([k, n]) => k !== 'online-good' && n > 0)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([k]) => k),
  );
  const lips = cells['online-good'];

  return (
    <div className="fg">
      <div className="fg-grid" role="table" aria-label="Where your misses finished">
        <span />
        <span className="fg-col">Low side</span>
        <span className="fg-col">On line</span>
        <span className="fg-col">High side</span>
        {ROWS.map(([pace, label]) => (
          <div className="fg-row" role="row" key={pace}>
            <span className="fg-k" role="rowheader">
              {label}
            </span>
            {SIDES.map((side) => {
              const key = `${side}-${pace}` as MissCell;
              const n = cells[key];
              if (key === 'online-good')
                return (
                  <span className="fg-cell fg-cup" role="cell" key={key}>
                    <i aria-hidden="true" />
                    <small>{lips} lipped</small>
                  </span>
                );
              return (
                <span className={top.has(key) ? 'fg-cell top' : 'fg-cell'} role="cell" key={key}>
                  <b className="num">{n}</b>
                  <small>{pct(n)}</small>
                </span>
              );
            })}
          </div>
        ))}
        <span />
        <span />
        <span className="fg-you" aria-hidden="true">
          <svg width="12" height="14" viewBox="0 0 12 14">
            <path d="M6 13V2M1.5 6 6 1.5 10.5 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          You
        </span>
        <span />
      </div>
      <p className="small muted">
        Seen from where you stand. The cup is the middle square. {judged} misses from 3 ft and out with a side and a pace
        tagged.
      </p>
    </div>
  );
}
