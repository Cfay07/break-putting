import { CountMark } from './MomentMark';
/**
 * The mark beside a record or streak on the round page, drawn from the app's own symbols: the
 * scorecard's birdie circle, the read curve, the three-putt dots, the cup and the putter face.
 */
type Kind = 'birdie' | 'read' | 'three' | 'cup' | 'face' | 'flag';

const KIND: Record<string, Kind> = {
  birdies: 'birdie',
  score: 'birdie',
  pars: 'birdie',
  par: 'birdie',
  nodouble: 'birdie',
  reads: 'read',
  threes: 'three',
  nothree: 'three',
  stroke: 'face',
  centre: 'face',
  line: 'face',
  pace: 'face',
  greens: 'flag',
  convert: 'flag',
  saves: 'flag',
};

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

export function RecordMark({ metric, n }: { metric: string; n?: number }) {
  const kind = KIND[metric] ?? 'cup';
  if (metric === 'birdies' && n !== undefined) return <CountMark kind="birdie" n={n} />;
  if (kind === 'birdie')
    return (
      <span className="rm-birdie num" aria-hidden="true">
        {n ?? ''}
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
          <rect x="5" y="7" width="18" height="10" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <circle cx="14" cy="12" r="2.4" fill="currentColor" />
        </>
      )}
      {kind === 'flag' && <path d="M9 21V3M9 4h11l-3 4 3 4H9" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />}
    </svg>
  );
}
