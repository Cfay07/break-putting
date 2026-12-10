import { go } from '../lib/router';
import type { RowNumber } from '../lib/statsHome';

export interface TopicRow {
  key: string;
  title: string;
  sub: string;
  num?: RowNumber | null;
  fmt?: (v: number) => string;
  /** Which way is good, so the arrow is green when it moved the right way. */
  better?: 'up' | 'down';
  /** Bar length, nought to one. */
  bar?: number;
  /** A small line of the number over time, oldest first, drawn in place of the bar. */
  spark?: number[];
  /** Shown in place of a trend, when there is a number but no comparison worth one. */
  note?: string;
  /** Not enough yet: the row greys out and this says how far there is to go. */
  locked?: string;
}

/** How far a number has to move before it earns an arrow, in its own units. */
const STILL = (v: number) => (Math.abs(v) <= 1 ? 0.02 : 0.1);

function Trend({ r, fmt, better }: { r: RowNumber; fmt: (v: number) => string; better: 'up' | 'down' }) {
  if (r.fresh) return <small className="flat">new tag</small>;
  if (r.before === null) return null;
  const d = r.now - r.before;
  if (Math.abs(d) < STILL(r.before)) return <small className="flat">same as before</small>;
  const good = better === 'up' ? d > 0 : d < 0;
  return (
    <small className={good ? 'up' : 'down'}>
      {d > 0 ? '▲' : '▼'} from {fmt(r.before)}
    </small>
  );
}

/** One row per topic: what it is, its number, and which way it is going. Each opens its own page. */
export function TopicRows({ rows, base = '/stats/t/' }: { rows: TopicRow[]; base?: string }) {
  return (
    <div className="topic-list">
      {rows.map((row) => (
        <button
          key={row.key}
          className={['topic-row', row.bar === undefined && !(row.spark && row.spark.length > 2) && 'nobar', row.locked !== undefined && 'locked']
            .filter(Boolean)
            .join(' ')}
          onClick={() => go(`${base}${row.key}`)}
        >
          <span className="tr-name">
            <b>
              {row.key === 'bleed' && <Drop />}
              {row.title}
            </b>
            <small>{row.sub}</small>
          </span>
          {row.spark && row.spark.length > 2 ? (
            <Spark values={row.spark} />
          ) : row.bar !== undefined ? (
            <span className="tr-bar">
              <i style={{ width: `${Math.max(0, Math.min(1, row.bar)) * 100}%` }} />
            </span>
          ) : null}
          <span className="tr-val num">
            {row.locked !== undefined && <small className="flat">{row.locked}</small>}
            {row.locked === undefined && (row.num && row.fmt ? row.fmt(row.num.now) : (row.note ?? ''))}
            {row.locked === undefined && row.num && row.fmt && (
              <Trend r={row.num} fmt={row.fmt} better={row.better ?? 'up'} />
            )}
          </span>
          <span className="chev">›</span>
        </button>
      ))}
    </div>
  );
}

function Drop() {
  return (
    <svg className="tr-drop" width="10" height="13" viewBox="0 0 10 13" aria-hidden="true">
      <path d="M5 0.5C5 0.5 0.8 5.6 0.8 8.4a4.2 4.2 0 0 0 8.4 0C9.2 5.6 5 0.5 5 0.5z" fill="currentColor" />
    </svg>
  );
}

function Spark({ values }: { values: number[] }) {
  const w = 84;
  const h = 24;
  const lo = Math.min(...values);
  const span = Math.max(...values) - lo || 1;
  const pts = values.map((v, i) => [(i / (values.length - 1)) * (w - 6) + 1, h - 3 - ((v - lo) / span) * (h - 6)]);
  const last = pts[pts.length - 1]!;
  return (
    <svg className="tr-spark" width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <polyline points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="3.2" fill="var(--accent)" />
    </svg>
  );
}
