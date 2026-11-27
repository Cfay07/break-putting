import type { ReactNode } from 'react';

/** The one number a topic page leads with, what it measures, and what it stands on. */
export function TopicHero({
  value,
  label,
  sub,
  tone,
  children,
}: {
  value: ReactNode;
  label: string;
  sub?: ReactNode;
  tone?: 'neg' | 'pos';
  children?: ReactNode;
}) {
  return (
    <div className="th">
      <div className="th-main">
        <strong className={tone ? `th-v num ${tone}` : 'th-v num'}>{value}</strong>
        <span className="th-label">{label}</span>
        {sub && <span className="th-sub">{sub}</span>}
      </div>
      {children}
    </div>
  );
}

export interface Tile {
  key: string;
  value: ReactNode;
  label: string;
  sub?: ReactNode;
  tone?: 'neg' | 'pos';
  onClick?: () => void;
}

/** Two or three supporting numbers under the hero, each a small card. */
export function Tiles({ tiles }: { tiles: Tile[] }) {
  if (!tiles.length) return null;
  return (
    <div className={`tiles tiles-${Math.min(tiles.length, 3)}`}>
      {tiles.map((t) => {
        const body = (
          <>
            <b className={t.tone ? `num ${t.tone}` : 'num'}>{t.value}</b>
            <small>{t.label}</small>
            {t.sub && <span>{t.sub}</span>}
          </>
        );
        return t.onClick ? (
          <button type="button" key={t.key} className="tile" onClick={t.onClick}>
            {body}
          </button>
        ) : (
          <div key={t.key} className="tile">
            {body}
          </div>
        );
      })}
    </div>
  );
}
