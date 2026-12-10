/** BREAK in Barlow Condensed Medium and the drawn "!": a putt that thins as it breaks into the ball. */
export function Wordmark() {
  return (
    <h1 className="wordmark" aria-label="BREAK!">
      BREAK
      <BreakMark className="wordmark-mark" />
    </h1>
  );
}

export function BreakMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 40 92" aria-hidden="true">
      <path
        d="M20 7 A7 7 0 0 1 34 7 C 36 30, 29.6 47.6, 16.6 64.7 A4.5 4.5 0 0 1 9.4 59.3 C 20.4 44.4, 22 30, 20 7 Z"
        fill="currentColor"
      />
      <circle cx="13" cy="83" r="8.5" fill="currentColor" />
    </svg>
  );
}

export function Avatar({ name, src }: { name: string; src?: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
  return (
    <a className={src ? 'avatar has-photo' : 'avatar'} href="#/settings" aria-label="Profile and settings">
      {src ? (
        <img src={src} alt="" className="avatar-img" />
      ) : initials ? (
        initials
      ) : (
        <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" strokeWidth="2" />
          <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      )}
    </a>
  );
}

const ICONS: Record<string, React.ReactNode> = {
  '/': (
    <>
      <path d="M8 21V3l10 4-10 4" />
      <path d="M4.5 21h7" />
    </>
  ),
  '/track': (
    <>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
    </>
  ),
  '/stats': <path d="M5 20v-8M12 20V4M19 20v-5" />,
  '/practice': (
    <>
      <path d="M6 6v12M18 6v12" />
      <circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none" />
    </>
  ),
  '/team': <path d="M12 3l8 3v6c0 4.5-3.4 7.6-8 9-4.6-1.4-8-4.5-8-9V6l8-3z" />,
  '/settings': (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" />
    </>
  ),
};

export function TabIcon({ path }: { path: string }) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[path]}
    </svg>
  );
}
