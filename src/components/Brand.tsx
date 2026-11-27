/** BREAK in Barlow Condensed Medium and the drawn "!": a putt that breaks into the ball it ends on. */
export function Wordmark() {
  return (
    <h1 className="wordmark" aria-label="BREAK!">
      BREAK
      <svg className="wordmark-mark" viewBox="0 0 40 92" aria-hidden="true">
        <path d="M27 7 C 29 30, 25 46, 13 62" fill="none" stroke="currentColor" strokeWidth="14" strokeLinecap="round" />
        <circle cx="13" cy="83" r="9" fill="currentColor" />
      </svg>
    </h1>
  );
}

export function Avatar({ name }: { name: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
  return (
    <a className="avatar" href="#/settings" aria-label="Profile and settings">
      {initials || (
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
