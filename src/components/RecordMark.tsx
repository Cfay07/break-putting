import { CountMark, MomentMark } from './MomentMark';
/**
 * The mark beside a record or streak on the round page. Each kind of number gets its own, so three
 * records in one round never wear the same icon, and a record about lag or par saves borrows the
 * mark its moment already uses.
 */
type Kind = 'birdie' | 'par' | 'burger' | 'read' | 'three' | 'cup' | 'face' | 'flag' | 'gained' | 'tally' | 'ruler' | 'longest' | 'gate' | 'pace';

const KIND: Record<string, Kind> = {
  birdies: 'birdie',
  score: 'birdie',
  pars: 'par',
  par: 'par',
  nodouble: 'burger',
  reads: 'read',
  threes: 'three',
  nothree: 'three',
  ones: 'cup',
  sg: 'gained',
  gained: 'gained',
  putts: 'tally',
  putts30: 'tally',
  feet: 'ruler',
  longest: 'longest',
  stroke: 'face',
  centre: 'face',
  line: 'gate',
  pace: 'pace',
  greens: 'flag',
};

/** Records about a length of putt show the length itself. */
const DISTANCE: Record<string, string> = { short: '<5', inside3: '<3', scoring: '3-10', mid: '10-20' };

const MOMENT: Record<string, 'lag' | 'save' | 'birdie'> = { lag: 'lag', saves: 'save', convert: 'birdie' };

/** Cleanest stroke is the round's Form: a putter and ball, the ball in the round's Form colour. */
export function FormMark({ ink }: { ink: string }) {
  return (
    <svg className="rm" width="28" height="26" viewBox="0 0 28 26" aria-hidden="true">
      <path d="M8.6 1.8 11.2 17.6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <rect x="4.2" y="17" width="12.4" height="5.4" rx="1.8" fill="currentColor" />
      <circle cx="22" cy="19" r="3.8" fill={ink} />
    </svg>
  );
}

/**
 * No doubles: a double cheeseburger, crossed out. Ink buns and patties, copper cheese and a copper
 * X, the same two colours every other mark is drawn in. The X sits on a paper edge so it reads
 * as lying over the burger at 30 px.
 */
function NoDoubles() {
  const x = 'M6.5 4.5 L25.5 25.5 M25.5 4.5 L6.5 25.5';
  return (
    <svg className="rm" width="30" height="28" viewBox="0 0 32 30" aria-hidden="true">
      <path d="M6 10.2 C6 3.5, 26 3.5, 26 10.2 Z" fill="currentColor" />
      <circle cx="11" cy="7.4" r="0.9" fill="var(--paper)" />
      <circle cx="21" cy="7.4" r="0.9" fill="var(--paper)" />
      <rect x="4" y="11.8" width="24" height="3.1" rx="1.55" fill="currentColor" />
      <path d="M6.5 11.8 H12.8 L9.6 15.8 Z" fill="var(--accent)" />
      <rect x="4" y="16.6" width="24" height="3.1" rx="1.55" fill="currentColor" />
      <path d="M19.2 16.6 H25.5 L22.4 20.6 Z" fill="var(--accent)" />
      <path d="M6 21.3 H26 V22.8 C26 24.7, 24.5 25.8, 22.5 25.8 H9.5 C7.5 25.8, 6 24.7, 6 22.8 Z" fill="currentColor" />
      <path d={x} stroke="var(--paper)" strokeWidth="4.4" strokeLinecap="round" />
      <path d={x} stroke="var(--accent)" strokeWidth="2.3" strokeLinecap="round" />
    </svg>
  );
}

/** Par or better: a heavy scoreboard equals sign, paired with a count on Most pars or better. */
function ParMark({ compact }: { compact?: boolean }) {
  if (compact) {
    return (
      <svg className="rm-par" width="16" height="16" viewBox="0 0 20 18" aria-hidden="true">
        <rect x="2" y="4.5" width="16" height="3.2" rx="1.6" fill="currentColor" />
        <rect x="2" y="10.5" width="16" height="3.2" rx="1.6" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg className="rm" width="26" height="24" viewBox="0 0 28 24" aria-hidden="true">
      <rect x="5.5" y="6.8" width="17" height="3.5" rx="1.75" fill="currentColor" />
      <rect x="5.5" y="13.7" width="17" height="3.5" rx="1.75" fill="currentColor" />
    </svg>
  );
}

const LINE = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export function RecordMark({ metric, n }: { metric: string; n?: number | string }) {
  const kind = KIND[metric] ?? 'cup';
  if (metric === 'birdies') return typeof n === 'number' ? <CountMark kind="birdie" n={n} /> : <MomentMark kind="birdie" />;
  if (MOMENT[metric]) return <MomentMark kind={MOMENT[metric]} />;
  if (DISTANCE[metric])
    return (
      <span className="rm-pill num" aria-hidden="true">
        {DISTANCE[metric]}
      </span>
    );
  if (kind === 'burger') return <NoDoubles />;
  if (kind === 'par')
    return typeof n === 'number' ? (
      <span className="mark-count" aria-hidden="true">
        <ParMark compact />
        <b className="num">{n}</b>
      </span>
    ) : (
      <ParMark />
    );
  if (kind === 'birdie')
    return (
      <span className="rm-birdie num" aria-hidden="true">
        {n ?? 'E'}
      </span>
    );
  return (
    <svg className="rm" width="26" height="24" viewBox="0 0 28 24" aria-hidden="true">
      {kind === 'read' && (
        <>
          <circle cx="14" cy="4" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M14 19 Q6 12 14 6.6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <circle cx="14" cy="20.5" r="2.2" fill="currentColor" />
        </>
      )}
      {kind === 'three' && (
        <>
          <circle cx="4" cy="12" r="2.4" fill="currentColor" />
          <circle cx="11" cy="12" r="2.4" fill="currentColor" />
          <circle cx="18" cy="12" r="2.4" fill="currentColor" />
          <circle cx="25" cy="12" r="2.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
        </>
      )}
      {kind === 'cup' && (
        <>
          <circle cx="14" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="14" cy="12" r="3.5" fill="currentColor" />
        </>
      )}
      {kind === 'face' && (
        <>
          <rect x="3" y="7" width="22" height="10" rx="2.2" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M8.5 7.5 V16.5 M19.5 7.5 V16.5" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="14" cy="12" r="2.5" fill="var(--accent)" />
        </>
      )}
      {kind === 'flag' && <path d="M9 21V3M9 4h11l-3 4 3 4H9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />}
      {kind === 'gained' && (
        <>
          <path d="M3 19 L10 12.5 L15 15.5 L23 6.5" {...LINE} strokeWidth="2" />
          <circle cx="23.5" cy="6" r="2.8" fill="currentColor" />
        </>
      )}
      {kind === 'tally' && <path d="M6 5v14 M11 5v14 M16 5v14 M21 5v14 M3 16.5 L24 7.5" {...LINE} />}
      {kind === 'ruler' && (
        <>
          <rect x="2" y="7.5" width="24" height="9" rx="1.6" {...LINE} />
          <path d="M7 7.5v4 M12 7.5v2.6 M17 7.5v4 M22 7.5v2.6" {...LINE} strokeWidth="1.5" />
        </>
      )}
      {kind === 'longest' && (
        <>
          <circle cx="4" cy="18.5" r="2.5" fill="currentColor" />
          <path d="M8 18 C 13 16.5, 16.5 16.5, 19.5 17" {...LINE} strokeDasharray="2.2 2.8" />
          <ellipse cx="23" cy="18" rx="3.2" ry="1.6" fill="none" stroke="currentColor" strokeWidth="1.6" />
          <path d="M23 17.5 V4.2" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M23 4.2 L27.5 6.6 L23 9 Z" fill="var(--accent)" />
        </>
      )}
      {kind === 'gate' && (
        <>
          <circle cx="4.6" cy="8" r="2.3" fill="currentColor" />
          <circle cx="23.4" cy="8" r="2.3" fill="currentColor" />
          <circle cx="14" cy="8" r="3.6" {...LINE} />
          <path d="M14 14.5v7.5" {...LINE} strokeWidth="2" strokeDasharray="2 2.6" />
        </>
      )}
      {kind === 'pace' && (
        <>
          <path d="M9.2 3 H18.8 L23 21 H5 Z M6.6 17 H21.4" {...LINE} />
          <path d="M14 17 L21.5 5" {...LINE} strokeWidth="2" />
          <circle cx="19" cy="9" r="2.4" fill="var(--accent)" />
        </>
      )}
    </svg>
  );
}
