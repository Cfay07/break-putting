/** The par that stopped a bleed: a green bandaid where the scorecard used to put a check. */
export function Bandaid({ size = 14, label }: { size?: number; label?: string }) {
  return (
    <svg
      className="bandaid"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <g transform="rotate(-38 12 12)">
        <rect x="1" y="7.6" width="22" height="8.8" rx="4.4" fill="var(--good)" />
        <rect x="9" y="7.6" width="6" height="8.8" fill="color-mix(in srgb, var(--good) 40%, white)" />
      </g>
    </svg>
  );
}
