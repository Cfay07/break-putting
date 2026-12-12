import type { MomentKind } from '../lib/highlights';

const INK = 'var(--ink)';
const COPPER = 'var(--accent)';
const PAPER = 'var(--paper)';

/** The shot of the round. A copper crown on the cup, and nothing else ever uses it. */
export function CrownHole({ size = 28, cup = INK }: { size?: number; cup?: string }) {
  return (
    <svg width={size} height={(size * 26) / 28} viewBox="0 0 28 26" role="img" aria-label="Shot of the round">
      <path
        d="M7 13 L6 4.5 L10.5 8.5 L14 3 L17.5 8.5 L22 4.5 L21 13 Z"
        fill={COPPER}
        stroke={COPPER}
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <ellipse cx="14" cy="20" rx="10" ry="3.8" fill={cup} />
    </svg>
  );
}

/** A mark with how many: the birdie head and a 3 for three birdie putts. */
export function CountMark({ kind, n }: { kind: MomentKind; n: number }) {
  return (
    <span className="mark-count">
      <MomentMark kind={kind} />
      <b className="num">{n}</b>
    </span>
  );
}

/** One ink mark per kind of moment, drawn on the 30 px slot the record icons use (Paper NEW 5, board D). */
export function MomentMark({ kind }: { kind: MomentKind | 'oneputts' }) {
  switch (kind) {
    case 'oneputts':
      return (
        <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="none" stroke={INK} strokeWidth="2" />
          <circle cx="12" cy="12" r="4" fill={INK} />
        </svg>
      );
    case 'chipin':
      return (
        <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
          <path d="M4 8 C 12 2, 20 6, 22 20" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" strokeDasharray="2.5 3" />
          <ellipse cx="21" cy="26" rx="8" ry="3" fill={INK} />
          <circle cx="21" cy="22" r="3" fill={INK} />
        </svg>
      );
    case 'birdie':
      return (
        <svg width="28" height="23" viewBox="0 0 34 28" aria-hidden="true">
          <circle cx="14" cy="15" r="11" fill={INK} />
          <path d="M24 11.5 L33 15 L24 18.5 Z" fill={COPPER} />
          <circle cx="17.5" cy="11.5" r="2" fill={PAPER} />
        </svg>
      );
    case 'eagle':
      return (
        <svg width="30" height="25" viewBox="0 0 34 28" aria-hidden="true">
          <path
            d="M2.5 23.1 C 4.3 19, 6.7 16, 9.5 14.1 L 5.9 14.7 C 8.7 10.5, 13.7 7.7, 19.9 7.7 C 21.8 7.7, 23.3 8.5, 24.1 9.9 L 21.1 11.9 L 22.9 15.9 C 18.1 16.3, 11.7 19, 2.5 23.1 Z"
            fill={INK}
          />
          <path
            d="M23.4 9.7 C 28.8 9.9, 32.3 13.1, 31.3 18.9 C 29 15.8, 26.4 14.8, 22.5 15.2 L 20.7 11.8 Z"
            fill={COPPER}
          />
          <path d="M16.3 11.8 L 20.4 12.6 L 17.5 14.1 Z" fill={PAPER} />
        </svg>
      );
    case 'save':
      return (
        <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
          <path d="M16 3 L27 7 V15 C27 22, 22 27, 16 29 C10 27, 5 22, 5 15 V7 Z" fill="none" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="16" cy="16" r="4" fill={INK} />
        </svg>
      );
    case 'comeback':
      return (
        <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
          <path d="M8 25 C 8 8, 26 6, 26 16 C 26 22, 20 24, 15 24" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M18 20.5 L14.5 24 L18 27.5" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="8" cy="26" r="3" fill={INK} />
        </svg>
      );
    case 'bleed':
      return (
        <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
          <g transform="rotate(45 16 16)">
            <rect x="2" y="12" width="28" height="8" rx="4" fill={PAPER} stroke={INK} strokeWidth="1.7" />
            <rect x="12.5" y="12" width="7" height="8" fill={INK} />
          </g>
          <g transform="rotate(-45 16 16)">
            <rect x="2" y="12" width="28" height="8" rx="4" fill={PAPER} stroke={INK} strokeWidth="1.7" />
            <rect x="12.5" y="12" width="7" height="8" fill={INK} />
            <circle cx="6.5" cy="16" r="0.9" fill={INK} />
            <circle cx="25.5" cy="16" r="0.9" fill={INK} />
          </g>
        </svg>
      );
    case 'lag':
      return (
        <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true">
          <circle cx="16" cy="16" r="13" fill="none" stroke={INK} strokeWidth="1.7" />
          <circle cx="16" cy="16" r="7.6" fill="none" stroke={INK} strokeWidth="1.5" strokeDasharray="2.5 2.5" />
          <circle cx="16" cy="16" r="1.9" fill={INK} />
          <circle cx="20.2" cy="19.8" r="2.3" fill={COPPER} stroke="var(--card)" strokeWidth="1.4" />
        </svg>
      );
  }
}
