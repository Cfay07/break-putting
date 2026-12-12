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
        <svg width="32" height="28" viewBox="0 0 36 32" aria-hidden="true">
          <path d="M16 15 C 12 10, 6 8, 1 9 L 4 11 L 1 13 L 5 14 L 2 16.5 L 8 16.5 C 11 17, 13 18, 15 20 Z" fill={INK} />
          <path d="M20 15 C 24 10, 30 8, 35 9 L 32 11 L 35 13 L 31 14 L 34 16.5 L 28 16.5 C 25 17, 23 18, 21 20 Z" fill={INK} />
          <ellipse cx="18" cy="19" rx="4.5" ry="7" fill={INK} />
          <path d="M15 25 L18 31 L21 25 Z" fill={INK} />
          <circle cx="18" cy="9.5" r="4.2" fill={PAPER} stroke={INK} strokeWidth="1.6" />
          <path d="M20.8 9.8 L24 11.2 L20.8 12.6 Z" fill={COPPER} />
          <circle cx="19.2" cy="8.6" r="0.9" fill={INK} />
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
          <circle cx="19" cy="15" r="10.5" fill="none" stroke={INK} strokeWidth="1.6" strokeDasharray="2.7 2.7" />
          <path
            d="M19 16.5V8 M19 8.4l4.6 1.9L19 12.2"
            fill="none"
            stroke={INK}
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M2.2 25.5 C 5.8 19.5, 9.6 18.2, 13.6 18.2" fill="none" stroke={INK} strokeWidth="1.7" strokeLinecap="round" />
          <circle cx="14.2" cy="18.2" r="2.2" fill={INK} />
        </svg>
      );
  }
}
