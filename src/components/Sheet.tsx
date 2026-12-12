import { useEffect, useRef, type ReactNode } from 'react';

// Sheets can stack (a course sheet over the round sheet), so the page stays pinned until the last
// one closes. iOS Safari ignores overflow: hidden on body, hence pinning it with position: fixed.
let openSheets = 0;
let savedScroll = 0;
let savedRoute = '';

let nextSheetId = 0;
const sheetStack: { id: number; close: () => void }[] = [];
const closedByPop = new Set<number>();
let ignoringPop = 0;

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    if (ignoringPop > 0) {
      ignoringPop--;
      return;
    }
    const top = sheetStack.pop();
    if (!top) return;
    closedByPop.add(top.id);
    top.close();
  });
}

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
  onBack,
  backLabel = 'Back',
  children,
  head,
  tall,
}: {
  title: string;
  onClose: () => void;
  /** Shows an explicit ‹ Back pill on the top-left for stacked / scouting sheets. */
  onBack?: () => void;
  backLabel?: string;
  children: ReactNode;
  /** A richer header in place of the plain title row. */
  head?: ReactNode;
  /** Nearly the whole screen, for the green page, which needs its map and its read on screen together. */
  tall?: boolean;
}) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    lockPage();
    const id = ++nextSheetId;
    const hashAtOpen = typeof window !== 'undefined' ? window.location.hash : '';
    const canHistory = typeof window !== 'undefined' && typeof window.history?.pushState === 'function';
    if (canHistory) {
      sheetStack.push({ id, close: () => closeRef.current() });
      window.history.pushState({ breakSheet: id }, '');
    }
    return () => {
      const idx = sheetStack.findIndex((s) => s.id === id);
      if (idx >= 0) sheetStack.splice(idx, 1);
      if (canHistory && !closedByPop.delete(id)) {
        if (window.location.hash === hashAtOpen && window.history.state?.breakSheet === id) {
          ignoringPop++;
          window.history.back();
        }
      }
      unlockPage();
    };
  }, []);

  return (
    <div className="sheet-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className={tall ? 'sheet sheet-tall' : 'sheet'} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          {onBack && (
            <button type="button" className="pill-btn sheet-back" onClick={onBack}>
              <svg width="8" height="13" viewBox="0 0 9 14" aria-hidden="true">
                <path
                  d="M7.5 1.5 2 7l5.5 5.5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              {backLabel}
            </button>
          )}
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
