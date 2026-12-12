import { useEffect, type ReactNode } from 'react';

// Sheets can stack (a course sheet over the round sheet), so the page stays pinned until the last
// one closes. iOS Safari ignores overflow: hidden on body, hence pinning it with position: fixed.
let openSheets = 0;
let savedScroll = 0;
let savedRoute = '';

function lockPage() {
  if (openSheets++ > 0) return;
  savedScroll = window.scrollY;
  savedRoute = window.location.hash;
  const b = document.body.style;
  b.position = 'fixed';
  b.top = `-${savedScroll}px`;
  b.left = '0';
  b.right = '0';
  b.overflow = 'hidden';
}

function unlockPage() {
  if (--openSheets > 0) return;
  const b = document.body.style;
  b.position = b.top = b.left = b.right = b.overflow = '';
  // A sheet that moves on (Start round) lands on a new page, which starts at its own top. Putting
  // back the old page's scroll there opened the round partway down and then jumped.
  if (window.location.hash === savedRoute) window.scrollTo(0, savedScroll);
}

export function Sheet({
  title,
  onClose,
  children,
  head,
  tall,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** A richer header in place of the plain title row. */
  head?: ReactNode;
  /** Nearly the whole screen, for the green page, which needs its map and its read on screen together. */
  tall?: boolean;
}) {
  useEffect(() => {
    lockPage();
    return unlockPage;
  }, []);

  return (
    <div className="sheet-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className={tall ? 'sheet sheet-tall' : 'sheet'} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          {head ?? <h3 className="sheet-title">{title}</h3>}
          <button type="button" className="pill-btn icon" aria-label="Close" onClick={onClose}>
            <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M2 2l10 10M12 2L2 12" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
