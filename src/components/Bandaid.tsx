/**
 * The par that stopped a bleed: a green bandaid where the scorecard used to put a check. A thin
 * strip with a pale pad and two holes at each end, so it reads as a bandaid at 16px.
 */
export function Bandaid({ size = 16, label }: { size?: number; label?: string }) {
  const holes = 'color-mix(in srgb, var(--good) 55%, black)';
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
        <rect x="0.5" y="8" width="23" height="8" rx="4" fill="var(--good)" />
        <rect x="8.6" y="8" width="6.8" height="8" fill="color-mix(in srgb, var(--good) 35%, white)" />
        <circle cx="4.2" cy="10.6" r="1.05" fill={holes} />
        <circle cx="4.2" cy="13.4" r="1.05" fill={holes} />
        <circle cx="19.8" cy="10.6" r="1.05" fill={holes} />
        <circle cx="19.8" cy="13.4" r="1.05" fill={holes} />
      </g>
    </svg>
  );
}
